/**
 * Host half of the SSH folders bundle: prepares SSH terminal launchers and
 * serves the authenticated endpoints the remote file browser uses.
 */
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { readFile, readdir, realpath } from 'node:fs/promises'
import path from 'node:path'
import { ExecHostFiles } from '@deepseek-ai/dsh-fs-exec-host'

const require = createRequire(import.meta.url)
const shells = require('./shells.cjs')

export const inject = ['execHosts', 'webServer']

const ROUTE_PREFIX = '/api/ssh-folders'
const MAX_TEXT_BYTES = 2 * 1024 * 1024
const MAX_BINARY_BYTES = 16 * 1024 * 1024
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

/**
 * Register terminal launchers and the remote file browser's HTTP routes.
 * @param {Context} ctx - Host context with exec-host and web-server services.
 */
export function apply(ctx) {
  prepareTerminalLaunchers(ctx)
  const files = new ExecHostFiles(ctx.execHosts)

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
