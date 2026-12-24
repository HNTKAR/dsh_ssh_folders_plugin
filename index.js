/**
 * Host half of the SSH folders bundle: prepares SSH terminal launchers and
 * serves the authenticated endpoints the remote file browser uses.
 */
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { readFile, readdir, realpath, mkdir, rm, stat, writeFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { ExecHostFiles } from '@deepseek-ai/dsh-fs-exec-host'

const require = createRequire(import.meta.url)
const shells = require('./shells.cjs')

export const inject = ['execHosts', 'webServer', 'commands']

const ROUTE_PREFIX = '/api/ssh-folders'
const MAX_TEXT_BYTES = 2 * 1024 * 1024
const MAX_BINARY_BYTES = 16 * 1024 * 1024
// Local mirror mode (/local … /remote): the remote folder is pulled into a per-session temporary directory,
// the Session's tool calls run there, and every completed turn pushes the changes back to the remote.
const MIRROR_STATE_VERSION = 1
const MAX_MIRROR_FILE_BYTES = 32 * 1024 * 1024
const MIRROR_CONCURRENCY = 4
const CONTENT_TYPES = {
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

function failure(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function errorResponse(error, signal) {
  if (signal?.aborted === true) {
    return json(499, { ok: false, error: { code: 'ssh-folders/cancelled', message: 'The request was cancelled.' } })
  }
  const code = typeof error?.code === 'string' ? error.code : 'ssh-folders/unavailable'
  const message = error instanceof Error ? error.message : String(error)
  let status = 500
  if (code === 'ssh-folders/unknown-host') status = 404
  else if (code === 'ssh-folders/invalid-request') status = 400
  else if (code === 'FS_NOT_FOUND') status = 404
  else if (code === 'FS_NOT_DIRECTORY' || code === 'FS_NOT_REGULAR_FILE') status = 400
  else if (code === 'FS_NOT_TEXT') status = 415
  else if (code === 'FS_TOO_LARGE') status = 413
  else if (code === 'FS_PERMISSION_DENIED' || code === 'FS_SANDBOX_DENIED') status = 403
  else if (code === 'FS_ABORTED') status = 499
  else if (code.startsWith('FS_') || code.startsWith('EXEC_HOST_')) status = 502
  return json(status, { ok: false, error: { code, message } })
}

function homeDirectory(ctx) {
  if (typeof ctx.dshHomePath === 'function') return ctx.dshHomePath('state', 'ssh-folders', 'shells')
  const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(home, 'state', 'ssh-folders', 'shells')
}

/** The store client-ui-exec-host stands remote workspace placeholders in. */
function remoteWorkspaceStore(ctx) {
  if (typeof ctx.dshHomePath === 'function') return ctx.dshHomePath('data', 'client-ui-exec-host', 'workspaces')
  const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(home, 'data', 'client-ui-exec-host', 'workspaces')
}

/**
 * Read the marker files that name the remote folder each placeholder directory stands for.
 * @param root - canonical absolute store directory.
 * @returns map of placeholder directory path to the remote host handle and folder it stands for.
 */
async function remoteWorkspaceMarkers(root) {
  const markers = new Map()
  let entries
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch {
    return markers
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const id = entry.name.slice(0, -'.json'.length)
    let value
    try {
      value = JSON.parse(await readFile(path.join(root, entry.name), 'utf8'))
    } catch {
      continue
    }
    if (typeof value !== 'object' || value === null) continue
    const { host, cwd, directory } = value
    if (typeof host !== 'string' || typeof cwd !== 'string' || typeof directory !== 'string') continue
    if (directory === '' || directory === '.' || directory === '..' || directory.includes('/')) continue
    markers.set(path.join(root, id, directory), { host, cwd })
  }
  return markers
}

function queryValue(url, name, required) {
  const value = url.searchParams.get(name)
  if (value === null || value.length === 0) {
    if (required) throw failure('ssh-folders/invalid-request', `Missing query parameter "${name}".`)
    return undefined
  }
  return value
}

function requireHandle(ctx, handle) {
  if (typeof handle !== 'string' || handle.length === 0) {
    throw failure('ssh-folders/invalid-request', 'A host handle is required.')
  }
  if (!ctx.execHosts.list().some(host => host.handle === handle)) {
    throw failure('ssh-folders/unknown-host', `The SSH host "${handle}" is not registered.`)
  }
  return handle
}

function parentPath(value) {
  if (typeof value !== 'string' || value.length === 0) return undefined
  const windows = /^[A-Za-z]:[\\/]/u.test(value) || value.includes('\\')
  const parent = windows ? path.win32.dirname(value) : path.posix.dirname(value)
  return parent === value ? undefined : parent
}

function contentType(file) {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
}

function registerRoute(ctx, endpoint, handler) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_PREFIX}/${endpoint}`,
    auth: 'required',
    resource: async (request, peer) => {
      if (peer?.principal.kind !== 'owner') {
        return json(403, {
          ok: false,
          error: { code: 'ssh-folders/forbidden', message: 'Owner access is required.' },
        })
      }
      try {
        return await handler(request)
      } catch (error) {
        return errorResponse(error, request.signal)
      }
    },
  }), `ssh-folders: ${endpoint} route`)
}

/** Prepare launchers used by the terminal shell selector. */
function prepareTerminalLaunchers(ctx) {
  try {
    const directory = homeDirectory(ctx)
    const plan = shells.syncWrappers(directory)
    if (plan.length > 0) ctx.logger.info(`ssh-folders: prepared ${plan.length} SSH terminal launcher(s) in ${directory}`)
  } catch (error) {
    ctx.logger.warn('ssh-folders: could not prepare SSH terminal launchers', error)
  }
}

/** Absolute temporary root that holds every local mirror directory. */
function mirrorRoot() {
  return path.join(tmpdir(), 'dsh-ssh-folders', 'mirrors')
}

/** Directory that holds the persisted mirror states, next to the terminal launchers. */
function mirrorStateDirectory(ctx) {
  if (typeof ctx.dshHomePath === 'function') return ctx.dshHomePath('state', 'ssh-folders', 'mirrors')
  const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(home, 'state', 'ssh-folders', 'mirrors')
}

/** A file-system-safe directory name for one Session id. */
function mirrorDirectoryName(sessionId) {
  const safe = String(sessionId).replace(/[^A-Za-z0-9._-]/gu, '_')
  return safe === '' || safe === '.' || safe === '..' ? '_' : safe
}

/** Whether a candidate path stays inside the mirror root, so cleanup never escapes it. */
function isInsideMirrorRoot(candidate) {
  const resolved = path.resolve(candidate)
  const root = path.resolve(mirrorRoot())
  return resolved.startsWith(root + path.sep)
}

/** Path module matching the remote folder's own syntax, judged from the remote path itself. */
function remoteSyntax(base) {
  const windows = /^[A-Za-z]:[\\/]/u.test(base) || base.includes('\\')
  return windows ? path.win32 : path.posix
}

/** Join one mirror-relative path (always `/`-separated) onto a remote folder path. */
function joinRemotePath(base, relative) {
  if (relative === '') return base
  const syntax = remoteSyntax(base)
  return syntax.join(base, ...relative.split('/'))
}

/** Run `worker` over `items` with at most `limit` concurrent calls, preserving result order. */
async function mapPool(items, limit, worker) {
  let next = 0
  const runners = []
  for (let index = 0; index < Math.min(limit, items.length); index += 1) {
    runners.push((async () => {
      while (next < items.length) {
        const current = next
        next += 1
        await worker(items[current], current)
      }
    })())
  }
  await Promise.all(runners)
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Read every persisted mirror state into `states`, replacing their content. */
async function loadMirrorStates(ctx, states) {
  states.clear()
  let entries
  try {
    entries = await readdir(mirrorStateDirectory(ctx))
  } catch {
    return
  }
  for (const name of entries) {
    if (!name.endsWith('.json')) continue
    let value
    try {
      value = JSON.parse(await readFile(path.join(mirrorStateDirectory(ctx), name), 'utf8'))
    } catch {
      continue
    }
    if (value === null || typeof value !== 'object' || value.version !== MIRROR_STATE_VERSION) continue
    const { sessionId, host, cwd, localPath, manifest, createdAt } = value
    if (typeof sessionId !== 'string' || sessionId === '') continue
    if (typeof host !== 'string' || typeof cwd !== 'string' || cwd === '') continue
    if (typeof localPath !== 'string' || !isInsideMirrorRoot(localPath)) continue
    if (manifest === null || typeof manifest !== 'object') continue
    const files = manifest.files
    if (files === null || typeof files !== 'object') continue
    const skipped = Array.isArray(manifest.skipped) ? manifest.skipped : []
    states.set(sessionId, {
      sessionId,
      host,
      cwd,
      localPath,
      manifest: { files: { ...files }, skipped },
      createdAt: typeof createdAt === 'number' ? createdAt : Date.now(),
    })
  }
}

/** Persist one mirror state atomically. */
async function writeMirrorState(ctx, state) {
  const directory = mirrorStateDirectory(ctx)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const file = path.join(directory, `${mirrorDirectoryName(state.sessionId)}.json`)
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  await rename(temporary, file)
}

/** Forget one persisted mirror state. */
async function removeMirrorState(ctx, sessionId) {
  try {
    await unlink(path.join(mirrorStateDirectory(ctx), `${mirrorDirectoryName(sessionId)}.json`), { force: true })
  } catch {
    // A missing or unreadable state file carries no mirror data worth failing for.
  }
}

/**
 * Pull one remote folder into a fresh local directory: every regular file below the size bound, every
 * directory recreated locally, symlinks and other entries recorded as skipped.
 * @param files - the exec-host file operations of the registry.
 * @param handle - execution host carrying the folder.
 * @param remoteCwd - canonical absolute remote folder.
 * @param localRoot - absolute local directory, created when missing.
 * @param signal - cancellation of the whole pull.
 * @returns the manifest of pulled files (`relative path -> {size, mtimeMs}`) and skipped entries.
 */
async function downloadRemoteFolder(files, handle, remoteCwd, localRoot, signal) {
  const client = files.files(handle)
  const manifest = { files: {}, skipped: [] }
  await mkdir(localRoot, { recursive: true, mode: 0o700 })
  const rootTarget = await client.resolve(remoteCwd, { signal })
  const walk = async (target, relative) => {
    const entries = await client.listDir(target, signal)
    const directories = []
    const regular = []
    for (const entry of entries) {
      const child = relative === '' ? entry.name : `${relative}/${entry.name}`
      if (entry.type === 'directory') directories.push({ entry, child })
      else if (entry.type === 'file') regular.push({ entry, child })
      else manifest.skipped.push({ path: child, reason: `unsupported entry type "${entry.type}"` })
    }
    await mapPool(regular, MIRROR_CONCURRENCY, async ({ entry, child }) => {
      const localFile = path.join(localRoot, ...child.split('/'))
      try {
        const bytes = await client.readBytes(entry.target, signal, MAX_MIRROR_FILE_BYTES)
        await writeFile(localFile, bytes, { mode: 0o600 })
        const info = await stat(localFile)
        manifest.files[child] = { size: bytes.byteLength, mtimeMs: Math.floor(info.mtimeMs) }
      } catch (error) {
        if (signal?.aborted === true) throw error
        const code = typeof error?.code === 'string' ? error.code : undefined
        manifest.skipped.push({ path: child, reason: errorMessage(error), ...(code === undefined ? {} : { code }) })
      }
    })
    for (const { entry, child } of directories) {
      await mkdir(path.join(localRoot, ...child.split('/')), { recursive: true })
      await walk(entry.target, child)
    }
  }
  await walk(rootTarget, '')
  return manifest
}

/** Collect every regular file of the local mirror as `{ rel, abs }`, skipping symlinks and other entries. */
async function collectMirrorFiles(root) {
  const collected = []
  const stack = ['']
  while (stack.length > 0) {
    const relative = stack.pop()
    const directory = relative === '' ? root : path.join(root, ...relative.split('/'))
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch {
      continue // A directory that vanished mid-sync is reported by the file-level check instead.
    }
    for (const entry of entries) {
      const child = relative === '' ? entry.name : `${relative}/${entry.name}`
      if (entry.isDirectory()) stack.push(child)
      else if (entry.isFile()) collected.push({ rel: child, abs: path.join(directory, entry.name) })
    }
  }
  return collected
}

/**
 * Push the local mirror's changes to the remote: upload files new or changed since the manifest, delete
 * remote files the mirror no longer holds, and persist the updated manifest. A missing mirror root is
 * reported as `mirror-missing` after the state was forgotten, never as a mass deletion.
 * @param files - the exec-host file operations of the registry.
 * @param ctx - Host context, for persisting the state.
 * @param states - the live mirror states.
 * @param state - the mirror state to synchronize.
 * @param signal - cancellation of the whole sync.
 * @returns `{ ok, uploaded, deleted, failures }`, or `{ ok: false, reason: 'mirror-missing' }`.
 */
async function syncMirrorToRemote(files, ctx, states, state, signal) {
  let rootInfo
  try {
    rootInfo = await stat(state.localPath)
  } catch {
    rootInfo = undefined
  }
  if (rootInfo === undefined || !rootInfo.isDirectory()) {
    states.delete(state.sessionId)
    await removeMirrorState(ctx, state.sessionId)
    ctx.logger.warn(`ssh-folders: the local mirror ${JSON.stringify(state.localPath)} of session ${state.sessionId} is gone; forgetting its state`)
    return { ok: false, reason: 'mirror-missing' }
  }
  const client = files.files(state.host)
  const localFiles = await collectMirrorFiles(state.localPath)
  const seen = new Set()
  const uploads = []
  for (const file of localFiles) {
    let info
    try {
      info = await stat(file.abs)
    } catch (error) {
      // A file that vanished between listing and statting counts as removed locally; a transient fault keeps it.
      if (error?.code === 'ENOENT') continue
      seen.add(file.rel)
      continue
    }
    seen.add(file.rel)
    const recorded = state.manifest.files[file.rel]
    const mtimeMs = Math.floor(info.mtimeMs)
    if (recorded === undefined || recorded.size !== info.size || recorded.mtimeMs !== mtimeMs) {
      uploads.push({ ...file, size: info.size, mtimeMs })
    }
  }
  const deletions = Object.keys(state.manifest.files).filter(relative => !seen.has(relative))
  const failures = []
  let uploaded = 0
  await mapPool(uploads, MIRROR_CONCURRENCY, async (file) => {
    try {
      const bytes = await readFile(file.abs)
      const target = await client.resolve(joinRemotePath(state.cwd, file.rel), { signal })
      await client.writeBytes(target, bytes, undefined, signal)
      state.manifest.files[file.rel] = { size: file.size, mtimeMs: file.mtimeMs }
      uploaded += 1
    } catch (error) {
      if (signal?.aborted === true) throw error
      failures.push({ path: file.rel, message: errorMessage(error) })
    }
  })
  let deleted = 0
  await mapPool(deletions, MIRROR_CONCURRENCY, async (relative) => {
    try {
      const target = await client.resolve(joinRemotePath(state.cwd, relative), { signal })
      await client.deleteFile(target, undefined, signal)
      delete state.manifest.files[relative]
      deleted += 1
    } catch (error) {
      if (signal?.aborted === true) throw error
      // The remote file is already absent, which is the outcome the sync wanted.
      if (error?.code === 'FS_STALE_VERSION' || error?.code === 'FS_NOT_FOUND') {
        delete state.manifest.files[relative]
        deleted += 1
        return
      }
      failures.push({ path: relative, message: errorMessage(error) })
    }
  })
  try {
    await writeMirrorState(ctx, state)
  } catch (error) {
    ctx.logger.warn(`ssh-folders: could not persist the mirror state of session ${state.sessionId}`, error)
  }
  return { ok: failures.length === 0, uploaded, deleted, failures }
}

/** Serialize the mirror synchronizations of one Session, one task after another. */
const mirrorSyncQueues = new Map()

function queueMirrorSync(sessionId, task) {
  const previous = mirrorSyncQueues.get(sessionId) ?? Promise.resolve()
  const running = previous.then(task, task)
  const tracked = running.finally(() => {
    if (mirrorSyncQueues.get(sessionId) === tracked) mirrorSyncQueues.delete(sessionId)
  })
  mirrorSyncQueues.set(sessionId, tracked)
  return tracked
}

/**
 * `/local`: pull the Session's remote folder into a per-session temporary directory, place the Session's
 * tool calls on that local copy, and remember the state so every completed turn syncs the changes back.
 * @param ctx - Host context.
 * @param states - the live mirror states.
 * @param files - the exec-host file operations.
 * @param invocation - the command invocation.
 * @returns the command result shown to the user.
 */
async function runLocalCommand(ctx, states, files, invocation) {
  const { agent, signal } = invocation
  const session = agent.session
  const execHostPolicy = ctx.get('execHostPolicy')
  const workingDirectory = ctx.get('workingDirectory')
  if (execHostPolicy === undefined || workingDirectory === undefined) {
    return { kind: 'error', text: 'exec-host-policy または working-directory サービスが利用できないため、ローカルミラーモードを開始できません。' }
  }
  if (states.has(session.id)) {
    return { kind: 'error', text: 'このセッションはすでにローカルミラーモードです。リモートでの作業に戻るには /remote を実行してください。' }
  }
  const current = execHostPolicy.currentHost(session)
  if (current.kind !== 'exec-host') {
    return { kind: 'error', text: 'このセッションはすでにローカルマシンで実行されています。/local はリモートのフォルダを対象にするセッションでのみ使えます。' }
  }
  const { id: host, cwd } = current
  if (!ctx.execHosts.list().some(entry => entry.handle === host)) {
    return { kind: 'error', text: `SSH ホスト "${host}" が登録されていません。` }
  }
  const localPath = path.join(mirrorRoot(), mirrorDirectoryName(session.id))
  if (!isInsideMirrorRoot(localPath)) {
    return { kind: 'error', text: 'ローカルミラーの場所を解決できませんでした。' }
  }
  try {
    await rm(localPath, { recursive: true, force: true })
    await mkdir(localPath, { recursive: true, mode: 0o700 })
  } catch (error) {
    return { kind: 'error', text: `ローカルミラーのフォルダを作成できませんでした: ${errorMessage(error)}` }
  }
  let manifest
  try {
    manifest = await downloadRemoteFolder(files, host, cwd, localPath, signal)
  } catch (error) {
    await rm(localPath, { recursive: true, force: true }).catch(() => {})
    if (signal?.aborted === true) return { kind: 'error', text: 'リモートフォルダのダウンロードが取り消されました。' }
    return { kind: 'error', text: `リモートフォルダのダウンロードに失敗しました: ${errorMessage(error)}` }
  }
  try {
    execHostPolicy.setAllowedHosts(session, [{ kind: 'local' }])
    await workingDirectory.set(agent, localPath, signal, null)
  } catch (error) {
    await rm(localPath, { recursive: true, force: true }).catch(() => {})
    if (signal?.aborted === true) return { kind: 'error', text: 'リモートフォルダのダウンロードが取り消されました。' }
    return { kind: 'error', text: `セッションをローカルミラーに移せませんでした: ${errorMessage(error)}` }
  }
  const state = {
    sessionId: session.id,
    host,
    cwd,
    localPath,
    manifest,
    createdAt: Date.now(),
  }
  states.set(session.id, state)
  try {
    await writeMirrorState(ctx, { version: MIRROR_STATE_VERSION, ...state })
  } catch (error) {
    ctx.logger.warn(`ssh-folders: could not persist the mirror state of session ${session.id}`, error)
  }
  const pulled = Object.keys(manifest.files).length
  const skipped = manifest.skipped.length
  const lines = [
    `${host}:${cwd} のリモートフォルダを ${pulled} ファイル、ローカルの ${localPath} に取り込みました。`,
    '以降、ファイルやシェルコマンドはこのローカルのコピーを対象に実行され、応答の完了ごとにリモートへ自動的に反映されます。',
  ]
  if (skipped > 0) lines.push(`${skipped} 項目はスキップしました（シンボリックリンク、${MAX_MIRROR_FILE_BYTES / (1024 * 1024)} MiB を超えるファイル、または読み取りに失敗した項目）。`)
  lines.push('リモートでの作業に戻るには /remote を実行してください。')
  return { kind: 'success', text: lines.join('\n') }
}

/**
 * `/remote`: sync the local mirror's remaining changes to the remote one last time, delete the mirror, and
 * place the Session's tool calls back on the remote folder.
 * @param ctx - Host context.
 * @param states - the live mirror states.
 * @param files - the exec-host file operations.
 * @param invocation - the command invocation.
 * @returns the command result shown to the user.
 */
async function runRemoteCommand(ctx, states, files, invocation) {
  const { agent, signal } = invocation
  const session = agent.session
  const execHostPolicy = ctx.get('execHostPolicy')
  const workingDirectory = ctx.get('workingDirectory')
  const state = states.get(session.id)
  if (state === undefined) {
    const current = execHostPolicy?.currentHost(session)
    if (current !== undefined && current.kind === 'exec-host') {
      return { kind: 'success', text: 'このセッションはすでにリモートホストで実行されています。削除するローカルミラーはありません。' }
    }
    return { kind: 'error', text: 'このセッションにはローカルミラーがありません。/local を先に実行してください。' }
  }
  const result = await queueMirrorSync(session.id, () => syncMirrorToRemote(files, ctx, states, state, signal))
  if (result.reason !== 'mirror-missing' && !result.ok) {
    const detail = result.failures
      .slice(0, 3)
      .map(failure => `${failure.path}: ${failure.message}`)
      .join(' / ')
    const extra = result.failures.length > 3 ? ` ほか ${result.failures.length - 3} 件` : ''
    return { kind: 'error', text: `リモートへの最終同期に失敗しました（${detail}${extra}）。ローカルミラーは保持しています。原因を解消してから /remote を再実行してください。` }
  }
  const originalDirectory = session.header?.cwd
  if (typeof originalDirectory !== 'string' || originalDirectory === '') {
    return { kind: 'error', text: 'セッションの元の作業フォルダを記録できないため、リモートに戻れませんでした。ミラーは保持しています。' }
  }
  try {
    execHostPolicy.setAllowedHosts(session, [{ kind: 'exec-host', id: state.host, cwd: state.cwd }])
    await workingDirectory.set(agent, originalDirectory, signal, { id: state.host, cwd: state.cwd })
  } catch (error) {
    if (signal?.aborted === true) return { kind: 'error', text: 'リモートへの移行が取り消されました。' }
    return { kind: 'error', text: `リモートホストに戻れませんでした: ${errorMessage(error)}。ミラーは保持しています。` }
  }
  await rm(state.localPath, { recursive: true, force: true }).catch((error) => {
    ctx.logger.warn(`ssh-folders: could not delete the local mirror ${JSON.stringify(state.localPath)}`, error)
  })
  states.delete(session.id)
  await removeMirrorState(ctx, session.id)
  const synced = result.reason === 'mirror-missing'
    ? '（ローカルミラーはすでに消失していたため、同期はスキップしました）'
    : `${result.uploaded} ファイルの追加・更新と ${result.deleted} ファイルの削除をリモートに反映しました。`
  return {
    kind: 'success',
    text: `ローカルミラーを削除し、${state.host}:${state.cwd} での作業に戻りました。${synced}`,
  }
}

/**
 * Register terminal launchers and the remote file browser's HTTP routes.
 * @param {Context} ctx - Host context with exec-host and web-server services.
 */
export function apply(ctx) {
  prepareTerminalLaunchers(ctx)
  const files = new ExecHostFiles(ctx.execHosts)
  // Local mirror mode: /local pulls the Session's remote folder into a temporary directory and every
  // completed turn syncs the changes back; /remote deletes the mirror and returns the Session to remote.
  const mirrorStates = new Map()
  void loadMirrorStates(ctx, mirrorStates)

  ctx.effect(() => ctx.commands.register({
    name: 'local',
    description: 'リモートのワークスペースフォルダをローカルの一時フォルダにミラーし、ローカルで作業する（応答完了ごとにリモートへ自動反映）',
    handler: invocation => runLocalCommand(ctx, mirrorStates, files, invocation),
  }), 'ssh-folders: local command')

  ctx.effect(() => ctx.commands.register({
    name: 'remote',
    description: 'ローカルミラーを削除し、リモートホストでの作業に戻る',
    handler: invocation => runRemoteCommand(ctx, mirrorStates, files, invocation),
  }), 'ssh-folders: remote command')

  ctx.effect(() => ctx.on('session/event', (session, event) => {
    if (event.type !== 'turn/end') return
    const state = mirrorStates.get(session.id)
    if (state === undefined) return
    void queueMirrorSync(session.id, () => syncMirrorToRemote(files, ctx, mirrorStates, state))
      .then((result) => {
        if (result.reason === 'mirror-missing') return // Already warned by syncMirrorToRemote.
        if (result.ok) {
          if (result.uploaded > 0 || result.deleted > 0) {
            ctx.logger.info(`ssh-folders: session ${session.id} synced ${result.uploaded} file(s) and ${result.deleted} deletion(s) to ${state.host}`)
          }
          return
        }
        const detail = result.failures
          .slice(0, 3)
          .map(failure => `${failure.path}: ${failure.message}`)
          .join(' / ')
        ctx.logger.warn(`ssh-folders: session ${session.id} could not sync some changes to ${state.host}: ${detail}`)
      })
      .catch((error) => {
        ctx.logger.warn(`ssh-folders: the mirror sync of session ${session.id} failed`, error)
      })
  }), 'ssh-folders: mirror sync')

  registerRoute(ctx, 'hosts', async () => {
    const hosts = ctx.execHosts.list()
      .map(({ handle, displayName }) => ({ handle, displayName }))
      .sort((left, right) => left.displayName.localeCompare(right.displayName)
        || left.handle.localeCompare(right.handle))
    return json(200, { ok: true, hosts })
  })

  registerRoute(ctx, 'selection', async (request) => {
    const sessionId = queryValue(new URL(request.url), 'sessionId', false)
    const sessions = ctx.get('sessions')
    const execHostPolicy = ctx.get('execHostPolicy')
    if (sessionId === undefined || sessions === undefined || execHostPolicy === undefined) {
      return json(200, { ok: true, selection: null })
    }
    const session = sessions.get(sessionId)
    if (session === undefined) return json(200, { ok: true, selection: null })
    const selection = execHostPolicy.currentHost(session)
    return json(200, {
      ok: true,
      selection: selection.kind === 'exec-host' ? { host: selection.id, cwd: selection.cwd } : null,
    })
  })

  // Names the Workspaces whose directory is a remote placeholder, so the browser can mark their rows.
  registerRoute(ctx, 'remote-workspaces', async () => {
    const registry = ctx.get('workspaceRegistry')
    if (registry === undefined) return json(200, { ok: true, workspaces: [] })
    let root
    try {
      root = await realpath(remoteWorkspaceStore(ctx))
    } catch {
      return json(200, { ok: true, workspaces: [] })
    }
    const markers = await remoteWorkspaceMarkers(root)
    const workspaces = []
    for (const workspace of registry.list()) {
      let canonical
      try {
        // A workspace names its main directory through its default environment (DSH 0.4's workspace
        // environments); the record replaces the removed `Workspace.path`.
        canonical = await realpath(registry.environments.mainDirectory(workspace.defaultEnvironmentId))
      } catch {
        continue // The main directory is gone or its environment unreadable, so it can no longer stand for a remote folder.
      }
      const stood = markers.get(canonical)
      if (stood !== undefined) workspaces.push({ id: workspace.id, host: stood.host, cwd: stood.cwd })
    }
    return json(200, { ok: true, workspaces })
  })

  registerRoute(ctx, 'capabilities', async (request) => {
    const url = new URL(request.url)
    const handle = requireHandle(ctx, queryValue(url, 'handle', true))
    const capabilities = await ctx.execHosts.capabilities(handle, { signal: request.signal })
    return json(200, {
      ok: true,
      platform: capabilities.platform,
      home: capabilities.home,
      cwd: capabilities.cwd,
    })
  })

  registerRoute(ctx, 'list', async (request) => {
    const url = new URL(request.url)
    const handle = requireHandle(ctx, queryValue(url, 'handle', true))
    const requested = queryValue(url, 'path', false)
    const client = files.files(handle)
    let directory = requested
    if (directory === undefined) {
      const capabilities = await ctx.execHosts.capabilities(handle, { signal: request.signal })
      directory = capabilities.home
    }
    const target = await client.resolve(directory, { signal: request.signal })
    const entries = await client.listDir(target, request.signal)
    const current = target.displayPath
    return json(200, {
      ok: true,
      path: current,
      parent: parentPath(current),
      entries: entries.map(entry => ({
        name: entry.name,
        type: entry.type,
        ...(entry.size === undefined ? {} : { size: entry.size }),
        path: entry.target.displayPath,
      })),
    })
  })

  registerRoute(ctx, 'read', async (request) => {
    const url = new URL(request.url)
    const handle = requireHandle(ctx, queryValue(url, 'handle', true))
    const file = queryValue(url, 'path', true)
    const result = await files.files(handle).readRegular(file, {
      signal: request.signal,
      streamMinSize: MAX_TEXT_BYTES + 1,
    })
    if (result.status === 'absent') throw failure('FS_NOT_FOUND', `The file "${file}" does not exist.`)
    if (result.status === 'not-file') throw failure('FS_NOT_REGULAR_FILE', `"${file}" is not a regular file.`)
    if (result.status === 'stream') throw failure('FS_TOO_LARGE', `The file "${file}" is larger than ${MAX_TEXT_BYTES} bytes.`)
    return json(200, {
      ok: true,
      path: result.target.displayPath,
      size: result.info.size,
      text: result.content,
    })
  })

  registerRoute(ctx, 'bytes', async (request) => {
    const url = new URL(request.url)
    const handle = requireHandle(ctx, queryValue(url, 'handle', true))
    const file = queryValue(url, 'path', true)
    const client = files.files(handle)
    const target = await client.resolve(file, { signal: request.signal })
    const info = await client.stat(target, request.signal)
    if (info === undefined) throw failure('FS_NOT_FOUND', `The file "${file}" does not exist.`)
    if (info.type !== 'file') throw failure('FS_NOT_REGULAR_FILE', `"${file}" is not a regular file.`)
    const bytes = await client.readBytes(target, request.signal, MAX_BINARY_BYTES)
    return new Response(bytes, {
      status: 200,
      headers: {
        'content-type': contentType(file),
        'content-length': String(bytes.byteLength),
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  })

}
