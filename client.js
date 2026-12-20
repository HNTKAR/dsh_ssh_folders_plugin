window.__ModuleLoader__.load({
  id: '@local/ssh-folders',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'sshFolders'
    const API = '/api/ssh-folders'
    const FILES_ID = '@local/ssh-folders/files'
    const FILES_KIND = 'ssh-files'
    const PREVIEW_ID = '@local/ssh-folders/preview'
    const PREVIEW_KIND = 'ssh-file'
    const ADDRESS_PREFIX = 'dsh-resource://ssh-file/'
    const IMAGE_EXTENSIONS = new Set(['avif', 'bmp', 'gif', 'ico', 'jpeg', 'jpg', 'png', 'svg', 'webp'])
    const PDF_EXTENSIONS = new Set(['pdf'])
    const WORKSPACE_ICON_ATTR = 'data-ssh-folders-remote'
    const WORKSPACE_ROW_KEY_PREFIX = 'workspace:'
    // The cloud-with-folder glyph of "Add a folder on another machine" (client-ui-exec-host's
    // FolderCloudIcon), re-drawn as an opaque white mask. Masking it over `background-color:
    // currentColor` makes the glyph take the workspace row's own icon colour — the same colour a
    // normal folder icon uses — so it stays neutral and turns blue only while the row is active
    // (`.folderActive` recolours the folder cell to the business-primary blue).
    const WORKSPACE_ICON_MASK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#ffffff" stroke-width="1">'
      + '<path d="M6.25 13.433H2.949C2.397 13.433 1.949 12.985 1.949 12.433V3.567C1.949 3.015 2.397 2.567 2.949 2.567H5.545C5.79 2.567 6.02 2.657 6.207 2.818L7.828 4.25C8.01 4.41 8.245 4.5 8.49 4.5H12.933C13.485 4.5 13.933 4.948 13.933 5.5V7.55"/>'
      + '<path d="M8.952 13.433A1.25 1.25 0 1 1 9.01 10.934A2.05 2.05 0 1 1 13.099 10.633A1.4 1.4 0 1 1 13.102 13.433Z"/>'
      + '</svg>'
    const WORKSPACE_ICON_MASK = `data:image/svg+xml,${encodeURIComponent(WORKSPACE_ICON_MASK_SVG)}`
    // The expanded (open-folder) shape: the product's stroke-based open-folder outline
    // (folder-open-outline) carrying the same cloud in its lower-right corner, so an expanded
    // remote workspace row opens its folder exactly like a local one and keeps the cloud mark.
    const WORKSPACE_ICON_MASK_OPEN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#ffffff" stroke-width="1">'
      + '<path d="M12.3994 13.5986H2.04956C1.49728 13.5986 1.04956 13.1509 1.04956 12.5986V3.40137C1.04956 2.84908 1.49728 2.40137 2.04956 2.40137H4.76632C5.01016 2.40137 5.24561 2.49046 5.42836 2.6519L6.94088 3.98799C7.12364 4.14943 7.35908 4.23852 7.60293 4.23852H12.3994C12.9517 4.23852 13.3994 4.68624 13.3994 5.23852V7.16991"/>'
      + '<path d="M2.55911 7.93683C2.67584 7.49906 3.07229 7.19446 3.52536 7.19446H13.6491C14.3061 7.19446 14.7846 7.81725 14.6153 8.45209L13.4411 12.856C13.3244 13.2938 12.9279 13.5984 12.4748 13.5984H2.35113C1.69411 13.5984 1.21562 12.9756 1.38489 12.3407L2.55911 7.93683Z"/>'
      + '<path d="M8.952 13.433A1.25 1.25 0 1 1 9.01 10.934A2.05 2.05 0 1 1 13.099 10.633A1.4 1.4 0 1 1 13.102 13.433Z"/>'
      + '</svg>'
    const WORKSPACE_ICON_MASK_OPEN = `data:image/svg+xml,${encodeURIComponent(WORKSPACE_ICON_MASK_OPEN_SVG)}`
    // A workspace row marks itself remote with the attribute; the rule hides the folder icon the browser
    // rendered and draws this plugin's glyph in its place. React's own nodes stay untouched, and the row's
    // hover swap to the expand chevron keeps working because the glyph lives in the folder cell.
    const WORKSPACE_ICON_CSS = `
[${WORKSPACE_ICON_ATTR}] > span:first-of-type > svg { display: none; }
[${WORKSPACE_ICON_ATTR}] > span:first-of-type::before { content: ''; flex: none; width: 16px; height: 16px; background-color: currentColor; -webkit-mask-image: url("${WORKSPACE_ICON_MASK}"); mask-image: url("${WORKSPACE_ICON_MASK}"); -webkit-mask-size: 16px 16px; mask-size: 16px 16px; -webkit-mask-position: center; mask-position: center; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; }
[${WORKSPACE_ICON_ATTR}][aria-expanded="true"] > span:first-of-type::before { -webkit-mask-image: url("${WORKSPACE_ICON_MASK_OPEN}"); mask-image: url("${WORKSPACE_ICON_MASK_OPEN}"); }
`

    const en = {
      'files.title': 'SSH files',
      'files.description': 'Browse files on an SSH host',
      'files.openAction': 'SSH files',
      'files.host': 'SSH host',
      'files.path': 'Remote folder path',
      'files.open': 'Open',
      'files.up': 'Up one folder',
      'files.home': 'Home folder',
      'files.refresh': 'Reload',
      'files.refreshHosts': 'Reload hosts',
      'files.hidden': 'Show hidden files',
      'files.loading': 'Reading remote folder…',
      'files.loadingHosts': 'Reading SSH hosts…',
      'files.empty': 'This folder is empty.',
      'files.emptyHidden': 'This folder contains only hidden entries.',
      'files.noHosts': 'No SSH hosts are configured. Add concrete Host entries to ~/.ssh/config.',
      'files.chooseHost': 'Choose an SSH host to browse its files.',
      'files.retry': 'Retry',
      'files.openFolder': 'Open folder {name}',
      'files.openFile': 'Open file {name}',
      'preview.title': 'SSH file',
      'preview.loading': 'Reading file…',
      'preview.reload': 'Reload',
      'preview.invalidAddress': 'The remote file address is invalid.',
      'error.notFound': 'The remote path does not exist.',
      'error.notDirectory': 'The remote path is not a folder.',
      'error.notFile': 'The remote path is not a regular file.',
      'error.permission': 'The SSH host could not read this remote path (permission denied).',
      'error.tooLarge': 'The file is larger than the preview limit.',
      'error.notText': 'The file is binary or not UTF-8 text.',
      'error.unknownHost': 'The SSH host is not registered. Reload the SSH hosts and choose it again.',
      'error.network': 'The browser could not reach the DSH Host.',
      'error.forbidden': 'This connection cannot read SSH files.',
      'error.generic': 'Could not complete the request: {message}',
    }

    const ja = {
      'files.title': 'SSH ファイル',
      'files.description': 'SSH ホストのファイルを閲覧',
      'files.openAction': 'SSH ファイル',
      'files.host': 'SSH ホスト',
      'files.path': 'リモートのフォルダパス',
      'files.open': '開く',
      'files.up': '1 つ上のフォルダ',
      'files.home': 'ホームフォルダ',
      'files.refresh': '再読み込み',
      'files.refreshHosts': 'ホストを再読み込み',
      'files.hidden': '隠しファイルを表示',
      'files.loading': 'リモートのフォルダを読み込み中…',
      'files.loadingHosts': 'SSH ホストを読み込み中…',
      'files.empty': 'このフォルダは空です。',
      'files.emptyHidden': 'このフォルダには隠し項目しかありません。',
      'files.noHosts': 'SSH ホストが設定されていません。~/.ssh/config に具体的な Host エントリを追加してください。',
      'files.chooseHost': 'SSH ホストを選択するとファイルを閲覧できます。',
      'files.retry': '再試行',
      'files.openFolder': 'フォルダ {name} を開く',
      'files.openFile': 'ファイル {name} を開く',
      'preview.title': 'SSH ファイル',
      'preview.loading': 'ファイルを読み込み中…',
      'preview.reload': '再読み込み',
      'preview.invalidAddress': 'リモートファイルのアドレスが不正です。',
      'error.notFound': 'リモートのパスが存在しません。',
      'error.notDirectory': 'リモートのパスはフォルダではありません。',
      'error.notFile': 'リモートのパスは通常ファイルではありません。',
      'error.permission': 'SSH ホストでリモートのパスを読めません（アクセスが拒否されました）。',
      'error.tooLarge': 'ファイルがプレビューの上限を超えています。',
      'error.notText': 'ファイルはバイナリか UTF-8 テキストではありません。',
      'error.unknownHost': 'SSH ホストが登録されていません。SSH ホストを再読み込みして選び直してください。',
      'error.network': 'ブラウザから DSH ホストに接続できませんでした。',
      'error.forbidden': 'この接続では SSH ファイルを読み取れません。',
      'error.generic': 'リクエストを完了できませんでした: {message}',
    }

    const CSS = `
.dsh-ssh-folders-root { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; }
.dsh-ssh-folders-header { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-ssh-folders-header select, .dsh-ssh-folders-header input { min-height: 28px; box-sizing: border-box; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; padding: 0 8px; }
.dsh-ssh-folders-header select { flex: 0 1 160px; min-width: 80px; }
.dsh-ssh-folders-path { display: flex; flex: 1 1 180px; min-width: 120px; gap: 4px; }
.dsh-ssh-folders-path input { flex: 1 1 auto; min-width: 0; }
.dsh-ssh-folders-button { display: inline-flex; align-items: center; justify-content: center; min-height: 28px; box-sizing: border-box; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; padding: 0 8px; cursor: pointer; }
.dsh-ssh-folders-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
.dsh-ssh-folders-button:disabled { opacity: 0.5; cursor: default; }
.dsh-ssh-folders-button:focus-visible, .dsh-ssh-folders-row:focus-visible, .dsh-ssh-folders-header select:focus-visible, .dsh-ssh-folders-header input:focus-visible, .dsh-ssh-folders-check input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-ssh-folders-check { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsh-ssh-folders-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 0; }
.dsh-ssh-folders-list:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; border-radius: var(--dsw-radius-sm); }
.dsh-ssh-folders-row { display: flex; width: 100%; align-items: center; gap: 6px; padding: 4px 10px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dsh-ssh-folders-row:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
.dsh-ssh-folders-row:disabled { opacity: 0.5; cursor: default; }
.dsh-ssh-folders-icon { width: 14px; height: 14px; flex: none; color: var(--dsw-alias-label-secondary); }
.dsh-ssh-folders-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-ssh-folders-meta { margin-left: auto; flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-ssh-folders-status { padding: 10px; color: var(--dsw-alias-label-secondary); }
.dsh-ssh-folders-error { margin: 8px 10px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-state-error-primary); border-radius: var(--dsw-radius-md); color: var(--dsw-alias-state-error-primary); }
.dsh-ssh-folders-error .dsh-ssh-folders-button { margin-top: 6px; }
.dsh-ssh-folders-empty { padding: 10px; color: var(--dsw-alias-label-secondary); }
.dsh-ssh-folders-preview-header { display: flex; flex: none; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-ssh-folders-preview-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-ssh-folders-preview-title strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.dsh-ssh-folders-preview-header .dsh-ssh-folders-button { margin-left: auto; flex: none; }
.dsh-ssh-folders-preview-body { flex: 1 1 auto; min-height: 0; overflow: auto; }
.dsh-ssh-folders-preview-body-frame { overflow: hidden; }
.dsh-ssh-folders-code { margin: 0; padding: 12px; white-space: pre; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }
.dsh-ssh-folders-image { display: block; max-width: calc(100% - 24px); height: auto; margin: 12px; }
.dsh-ssh-folders-frame { display: block; width: 100%; height: 100%; border: 0; background: var(--dsw-alias-bg-base); }
.dsh-ssh-folders-action { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 4px; border: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.dsh-ssh-folders-action:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-primary); }
.dsh-ssh-folders-action:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-ssh-folders-action svg { width: 16px; height: 16px; flex: none; }
`

    function withCode(error, code) {
      const failure = error instanceof Error ? error : new Error(String(error))
      if (failure.code === undefined) failure.code = code
      return failure
    }

    async function requestJson(endpoint, params, signal) {
      const url = new URL(`${API}/${endpoint}`, document.baseURI)
      for (const [name, value] of Object.entries(params ?? {})) {
        if (value !== undefined && value !== null) url.searchParams.set(name, String(value))
      }
      let response
      try {
        response = await fetch(url, {
          signal,
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        })
      } catch (error) {
        if (signal?.aborted === true) throw error
        throw withCode(error, 'ssh-folders/network')
      }
      let body
      try {
        body = await response.json()
      } catch (error) {
        if (signal?.aborted === true) throw error
        throw withCode(new Error(`HTTP ${response.status}`), 'ssh-folders/invalid-response')
      }
      if (body === null || typeof body !== 'object' || body.ok !== true) {
        const failure = new Error(body?.error?.message ?? `HTTP ${response.status}`)
        failure.code = body?.error?.code ?? 'ssh-folders/invalid-response'
        throw failure
      }
      return body
    }

    function errorText(t, error) {
      const code = error?.code
      const message = error?.message ?? String(error)
      if (code === 'FS_NOT_FOUND') return t('error.notFound')
      if (code === 'FS_NOT_DIRECTORY') return t('error.notDirectory')
      if (code === 'FS_NOT_REGULAR_FILE') return t('error.notFile')
      if (code === 'FS_PERMISSION_DENIED' || code === 'FS_SANDBOX_DENIED') return t('error.permission')
      if (code === 'FS_TOO_LARGE') return t('error.tooLarge')
      if (code === 'FS_NOT_TEXT') return t('error.notText')
      if (code === 'ssh-folders/unknown-host') return t('error.unknownHost')
      if (code === 'ssh-folders/forbidden') return t('error.forbidden')
      if (code === 'ssh-folders/network') return t('error.network')
      if (typeof code === 'string' && code.startsWith('EXEC_HOST_')) return t('error.generic', { message })
      return t('error.generic', { message })
    }

    function basenameOf(value) {
      const text = String(value).replace(/[\\/]+$/u, '')
      const slash = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'))
      return slash >= 0 ? text.slice(slash + 1) : text
    }

    function extensionOf(value) {
      const name = basenameOf(value).toLowerCase()
      const dot = name.lastIndexOf('.')
      return dot >= 0 ? name.slice(dot + 1) : ''
    }

    function previewKind(value) {
      const extension = extensionOf(value)
      if (IMAGE_EXTENSIONS.has(extension)) return 'image'
      if (PDF_EXTENSIONS.has(extension)) return 'pdf'
      return 'text'
    }

    function fileAddress(handle, displayName, path) {
      return `${ADDRESS_PREFIX}${encodeURIComponent(handle)}/${encodeURIComponent(displayName)}/${encodeURIComponent(path)}`
    }

    function parseAddress(address) {
      if (typeof address !== 'string' || !address.startsWith(ADDRESS_PREFIX)) return undefined
      const rest = address.slice(ADDRESS_PREFIX.length)
      const first = rest.indexOf('/')
      if (first <= 0) return undefined
      const second = rest.indexOf('/', first + 1)
      if (second <= first + 1) return undefined
      try {
        return {
          handle: decodeURIComponent(rest.slice(0, first)),
          displayName: decodeURIComponent(rest.slice(first + 1, second)),
          path: decodeURIComponent(rest.slice(second + 1)),
        }
      } catch {
        return undefined
      }
    }

    function formatBytes(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return ''
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10240 ? 1 : 0)} KiB`
      return `${(value / (1024 * 1024)).toFixed(1)} MiB`
    }

    function FolderIcon({ size = 14 }) {
      return h('svg', {
        className: 'dsh-ssh-folders-icon', width: size, height: size, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M1.8 4.2A1.2 1.2 0 0 1 3 3h3l1.5 1.5H13a1.2 1.2 0 0 1 1.2 1.2v6.1A1.2 1.2 0 0 1 13 13H3a1.2 1.2 0 0 1-1.2-1.2V4.2Z' }))
    }

    function FileIcon({ size = 14 }) {
      return h('svg', {
        className: 'dsh-ssh-folders-icon', width: size, height: size, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M4 1.8h5l3 3v9.4H4V1.8Z' }),
      h('path', { d: 'M9 1.8v3h3' }))
    }

    function UpIcon({ size = 14 }) {
      return h('svg', {
        className: 'dsh-ssh-folders-icon', width: size, height: size, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M3.5 10.5 8 6l4.5 4.5' }))
    }

    function HomeIcon({ size = 14 }) {
      return h('svg', {
        className: 'dsh-ssh-folders-icon', width: size, height: size, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M2.5 7.5 8 2.5l5.5 5' }),
      h('path', { d: 'M4 6.8V13h8V6.8' }))
    }

    function RefreshIcon({ size = 14 }) {
      return h('svg', {
        className: 'dsh-ssh-folders-icon', width: size, height: size, viewBox: '0 0 16 16',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M12.5 8a4.5 4.5 0 1 1-1.32-3.18' }),
      h('path', { d: 'M12.5 3.5V7H9' }))
    }

    function SshFoldersIcon({ size = 16, color = '#4A65E8' }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': true,
      },
      h('path', {
        d: 'M4.5 11.2V9.8a2.3 2.3 0 0 1 2.3-2.3h6.4l2.3 2.4h13.7a2.3 2.3 0 0 1 2.3 2.3v12.6a2.3 2.3 0 0 1-2.3 2.3H6.8a2.3 2.3 0 0 1-2.3-2.3v-13Z',
        fill: color, fillOpacity: 0.18, stroke: color, strokeWidth: 2.2, strokeLinejoin: 'round',
      }),
      h('path', { d: 'm11 18.2 3.2 3.1L11 24.4', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M17.2 24.4h4.8', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' }))
    }

    function errorBox(t, error, retry) {
      return h('div', { className: 'dsh-ssh-folders-error', role: 'alert' },
        h('div', null, errorText(t, error)),
        h('button', { type: 'button', className: 'dsh-ssh-folders-button', onClick: retry }, t('files.retry')))
    }

    /**
     * Mark the sidebar rows of remote workspaces so their CSS draws this plugin's SSH icon instead of the
     * folder icon. The workspace browser renders no decoration slot for a row's icon, so the mark is one
     * data attribute on the row element and the replacement is one style rule; a MutationObserver re-applies
     * the mark when rows appear, and a changed row set refetches the remote names from the Host.
     * @param ctx - the browser plugin context.
     */
    function startRemoteWorkspaceIcons(ctx) {
      const remoteIds = new Set()
      let styleElement
      let observer
      let timer
      let rowKeysSeen = ''
      let fetching = false
      let lastFetch = 0

      const rowSelector = `[data-row-key^="${WORKSPACE_ROW_KEY_PREFIX}"]`

      const applyIcons = () => {
        for (const row of document.querySelectorAll(rowSelector)) {
          const id = (row.getAttribute('data-row-key') ?? '').slice(WORKSPACE_ROW_KEY_PREFIX.length)
          if (id !== '' && remoteIds.has(id)) row.setAttribute(WORKSPACE_ICON_ATTR, '1')
          else row.removeAttribute(WORKSPACE_ICON_ATTR)
        }
      }

      const refresh = async () => {
        const now = Date.now()
        if (fetching || now - lastFetch < 2000) return
        fetching = true
        lastFetch = now
        try {
          const data = await requestJson('remote-workspaces', {})
          remoteIds.clear()
          for (const item of data.workspaces ?? []) remoteIds.add(String(item.id))
          applyIcons()
        } catch {
          // The previous set stays; the next row change or plugin reload retries.
        } finally {
          fetching = false
        }
      }

      ctx.effect(() => {
        styleElement = document.createElement('style')
        styleElement.setAttribute('data-ssh-folders-workspace-icons', '')
        styleElement.textContent = WORKSPACE_ICON_CSS
        document.head.append(styleElement)
        const rescan = () => {
          if (timer !== undefined) return
          timer = setTimeout(() => {
            timer = undefined
            let keys = ''
            for (const row of document.querySelectorAll(rowSelector)) {
              keys += `${row.getAttribute('data-row-key')}\n`
            }
            applyIcons()
            if (keys !== rowKeysSeen) {
              rowKeysSeen = keys
              void refresh()
            }
          }, 120)
        }
        observer = new MutationObserver(rescan)
        observer.observe(document.body, { childList: true, subtree: true })
        void refresh()
        return () => {
          observer.disconnect()
          if (timer !== undefined) clearTimeout(timer)
          styleElement.remove()
        }
      }, 'ssh-folders: workspace icons')
    }

    function SshFilesPage({ t, useTabInfo, sessionId }) {
      const { tab } = useTabInfo()
      const [hosts, setHosts] = useState(null)
      const [hostsError, setHostsError] = useState(null)
      const [host, setHost] = useState('')
      const [pathInput, setPathInput] = useState('')
      const [parent, setParent] = useState(undefined)
      const [entries, setEntries] = useState(null)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState(null)
      const [showHidden, setShowHidden] = useState(false)
      const [hostsToken, setHostsToken] = useState(0)
      const abortRef = useRef(undefined)
      const requestRef = useRef(0)
      const hostRef = useRef('')
      const listRef = useRef(null)
      const restoreFocusRef = useRef(false)

      const loadList = useCallback((nextHost, nextPath, restoreFocus = false) => {
        if (!nextHost) return
        restoreFocusRef.current = restoreFocus
        setHost(nextHost)
        if (abortRef.current !== undefined) abortRef.current.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const request = ++requestRef.current
        setLoading(true)
        setError(null)
        setEntries(null)
        setParent(undefined)
        setPathInput(nextPath ?? '')
        void requestJson('list', {
          handle: nextHost,
          ...(nextPath === undefined ? {} : { path: nextPath }),
        }, controller.signal).then((data) => {
          if (controller.signal.aborted || request !== requestRef.current) return
          setHost(nextHost)
          setPathInput(data.path)
          setParent(data.parent)
          setEntries(data.entries)
          setLoading(false)
        }, (failure) => {
          if (controller.signal.aborted || request !== requestRef.current) return
          setLoading(false)
          setError(failure)
        })
      }, [])

      useEffect(() => {
        const controller = new AbortController()
        let cancelled = false
        setHosts(null)
        setHostsError(null)
        const selection = sessionId === undefined
          ? Promise.resolve({ selection: null })
          : requestJson('selection', { sessionId }, controller.signal).catch(() => ({ selection: null }))
        Promise.all([requestJson('hosts', {}, controller.signal), selection]).then(([data, selected]) => {
          if (cancelled) return
          setHosts(data.hosts)
          const current = hostRef.current
          if (current !== '' && data.hosts.some(item => item.handle === current)) return
          const preferred = selected.selection
          if (preferred !== null && preferred !== undefined
            && data.hosts.some(item => item.handle === preferred.host)) {
            loadList(preferred.host, preferred.cwd || undefined)
          } else {
            if (abortRef.current !== undefined) abortRef.current.abort()
            requestRef.current += 1
            hostRef.current = ''
            setHost('')
            setEntries(null)
            setPathInput('')
            setParent(undefined)
            setLoading(false)
            setError(null)
          }
        }, (failure) => {
          if (cancelled) return
          setHostsError(failure)
        })
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [sessionId, hostsToken, loadList])

      useEffect(() => {
        hostRef.current = host
      }, [host])

      useEffect(() => {
        if (restoreFocusRef.current && !loading && entries !== null && listRef.current !== null) {
          restoreFocusRef.current = false
          listRef.current.focus()
        }
      }, [loading, entries])

      useEffect(() => () => {
        if (abortRef.current !== undefined) abortRef.current.abort()
        requestRef.current += 1
      }, [])

      const visibleEntries = useMemo(() => {
        if (entries === null) return null
        const rank = (entry) => entry.type === 'directory' ? 0 : entry.type === 'file' ? 1 : 2
        return entries
          .filter(entry => showHidden || !entry.name.startsWith('.'))
          .slice()
          .sort((left, right) => rank(left) - rank(right)
            || left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: 'base' }))
      }, [entries, showHidden])

      const submitPath = useCallback((event) => {
        event.preventDefault()
        if (!host || loading) return
        const target = pathInput.trim()
        loadList(host, target === '' ? undefined : target)
      }, [host, loading, pathInput, loadList])

      const refresh = useCallback(() => {
        if (host && !loading) loadList(host, pathInput.trim() === '' ? undefined : pathInput.trim())
      }, [host, loading, pathInput, loadList])

      const retryList = useCallback(() => {
        if (host) loadList(host, pathInput.trim() === '' ? undefined : pathInput.trim())
      }, [host, pathInput, loadList])

      const openEntry = useCallback((entry, restoreFocus) => {
        if (!host) return
        if (entry.type === 'directory') loadList(host, entry.path, restoreFocus)
        else if (entry.type === 'file') {
          const displayName = hosts?.find(item => item.handle === host)?.displayName ?? host
          tab.actions.openResource(fileAddress(host, displayName, entry.path), { replaceTab: false })
        }
      }, [hosts, host, loadList, tab.actions])

      const hostSelect = hosts !== null && hosts.length > 0
        ? h('select', {
          'aria-label': t('files.host'),
          title: t('files.host'),
          value: host,
          onChange: (event) => { loadList(event.target.value, undefined) },
        },
        host === '' ? h('option', { value: '', disabled: true }, t('files.chooseHost')) : null,
        hosts.map(item => h('option', { key: item.handle, value: item.handle }, item.displayName)))
        : null
      const hasHost = host !== ''

      let content
      if (hostsError !== null) {
        content = h('div', { className: 'dsh-ssh-folders-error', role: 'alert' },
          h('div', null, errorText(t, hostsError)),
          h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            onClick: () => { setHostsToken(value => value + 1) },
          }, t('files.retry')))
      } else if (hosts === null) {
        content = h('div', { className: 'dsh-ssh-folders-status', role: 'status' }, t('files.loadingHosts'))
      } else if (hosts.length === 0) {
        content = h('div', { className: 'dsh-ssh-folders-empty' }, t('files.noHosts'))
      } else if (!hasHost) {
        content = h('div', { className: 'dsh-ssh-folders-empty' }, t('files.chooseHost'))
      } else if (loading) {
        content = h('div', { className: 'dsh-ssh-folders-status', role: 'status', 'aria-busy': true }, t('files.loading'))
      } else if (error !== null) {
        content = errorBox(t, error, retryList)
      } else if (visibleEntries !== null && visibleEntries.length === 0) {
        content = h('div', { className: 'dsh-ssh-folders-empty' },
          entries !== null && entries.length > 0 && !showHidden ? t('files.emptyHidden') : t('files.empty'))
      } else if (visibleEntries !== null) {
        content = h('div', { className: 'dsh-ssh-folders-list', ref: listRef, tabIndex: -1 }, visibleEntries.map(entry => h('button', {
          key: entry.path,
          type: 'button',
          className: 'dsh-ssh-folders-row',
          disabled: entry.type === 'other',
          title: entry.path,
          'aria-label': entry.type === 'directory'
            ? t('files.openFolder', { name: entry.name })
            : entry.type === 'file' ? t('files.openFile', { name: entry.name }) : entry.name,
          onClick: (event) => { openEntry(entry, event.detail === 0) },
        },
        entry.type === 'directory'
          ? h(FolderIcon, { size: 14 })
          : h(FileIcon, { size: 14 }),
        h('span', { className: 'dsh-ssh-folders-name' }, entry.name),
        entry.type === 'file' && entry.size !== undefined
          ? h('span', { className: 'dsh-ssh-folders-meta' }, formatBytes(entry.size))
          : null)))
      } else {
        content = null
      }

      return h('div', { className: 'dsh-ssh-folders-root' },
        h('style', null, CSS),
        h('div', { className: 'dsh-ssh-folders-header' },
          hostSelect,
          h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            'aria-label': t('files.refreshHosts'), title: t('files.refreshHosts'),
            disabled: hosts === null,
            onClick: () => { setHostsToken(value => value + 1) },
          }, t('files.refreshHosts')),
          hasHost && h('form', { className: 'dsh-ssh-folders-path', onSubmit: submitPath },
            h('input', {
              type: 'text',
              'aria-label': t('files.path'),
              placeholder: t('files.path'),
              value: pathInput,
              onChange: (event) => { setPathInput(event.target.value) },
              spellCheck: false,
              autoComplete: 'off',
            }),
            h('button', { type: 'submit', className: 'dsh-ssh-folders-button', disabled: loading }, t('files.open'))),
          hasHost && h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            'aria-label': t('files.up'), title: t('files.up'),
            disabled: parent === undefined || loading,
            onClick: () => { if (parent !== undefined) loadList(host, parent) },
          }, h(UpIcon, { size: 14 })),
          hasHost && h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            'aria-label': t('files.home'), title: t('files.home'),
            disabled: loading,
            onClick: () => { loadList(host, undefined) },
          }, h(HomeIcon, { size: 14 })),
          hasHost && h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            'aria-label': t('files.refresh'), title: t('files.refresh'),
            disabled: loading,
            onClick: refresh,
          }, h(RefreshIcon, { size: 14 })),
          hasHost && h('label', { className: 'dsh-ssh-folders-check' },
            h('input', {
              type: 'checkbox',
              checked: showHidden,
              onChange: (event) => { setShowHidden(event.target.checked) },
            }),
            t('files.hidden'))),
        content)
    }

    function SshFilePreview({ t, useTabInfo }) {
      const { tab } = useTabInfo()
      const parsed = useMemo(() => parseAddress(tab.contentId), [tab.contentId])
      const [reload, setReload] = useState(0)
      const [state, setState] = useState({ status: 'loading' })

      useEffect(() => {
        if (parsed === undefined) return undefined
        const controller = new AbortController()
        setState({ status: 'loading' })
        let objectUrl
        const kind = previewKind(parsed.path)
        const load = async () => {
          if (kind === 'image' || kind === 'pdf') {
            const url = new URL(`${API}/bytes`, document.baseURI)
            url.searchParams.set('handle', parsed.handle)
            url.searchParams.set('path', parsed.path)
            const response = await fetch(url, { signal: controller.signal, credentials: 'same-origin' })
            if (!response.ok) {
              let payload
              try { payload = await response.json() } catch { payload = undefined }
              const failure = new Error(payload?.error?.message ?? `HTTP ${response.status}`)
              failure.code = payload?.error?.code ?? 'ssh-folders/invalid-response'
              throw failure
            }
            const blob = await response.blob()
            if (controller.signal.aborted) return
            const nextUrl = URL.createObjectURL(blob)
            if (controller.signal.aborted) {
              URL.revokeObjectURL(nextUrl)
              return
            }
            objectUrl = nextUrl
            setState({ status: 'ready', kind, url: nextUrl, size: blob.size })
          } else {
            const data = await requestJson('read', { handle: parsed.handle, path: parsed.path }, controller.signal)
            if (controller.signal.aborted) return
            setState({ status: 'ready', kind: 'text', text: data.text, size: data.size, path: data.path })
          }
        }
        load().catch((failure) => {
          if (controller.signal.aborted) return
          setState({ status: 'error', error: failure, kind })
        })
        return () => {
          controller.abort()
          if (objectUrl !== undefined) URL.revokeObjectURL(objectUrl)
        }
      }, [parsed, reload])

      const title = parsed === undefined ? t('preview.title') : basenameOf(parsed.path)
      const host = parsed === undefined ? '' : parsed.displayName
      const path = parsed === undefined ? '' : parsed.path

      let body
      if (parsed === undefined) {
        body = h('div', { className: 'dsh-ssh-folders-error', role: 'alert' }, t('preview.invalidAddress'))
      } else if (state.status === 'loading') {
        body = h('div', { className: 'dsh-ssh-folders-status', role: 'status', 'aria-busy': true }, t('preview.loading'))
      } else if (state.status === 'error') {
        body = errorBox(t, state.error, () => { setReload(value => value + 1) })
      } else if (state.kind === 'text') {
        body = h('pre', { className: 'dsh-ssh-folders-code' }, state.text)
      } else if (state.kind === 'image') {
        body = h('img', { className: 'dsh-ssh-folders-image', src: state.url, alt: title })
      } else {
        body = h('iframe', { className: 'dsh-ssh-folders-frame', src: state.url, title })
      }

      return h('div', { className: 'dsh-ssh-folders-root' },
        h('style', null, CSS),
        h('div', { className: 'dsh-ssh-folders-preview-header' },
          h('div', { className: 'dsh-ssh-folders-preview-title', title: path },
            h('strong', null, title),
            host === '' ? null : ` — ${host}`),
          h('button', {
            type: 'button', className: 'dsh-ssh-folders-button',
            onClick: () => { setReload(value => value + 1) },
          }, t('preview.reload'))),
        h('div', {
          className: state.status === 'ready' && state.kind === 'pdf'
            ? 'dsh-ssh-folders-preview-body dsh-ssh-folders-preview-body-frame'
            : 'dsh-ssh-folders-preview-body',
        }, body))
    }

    function OpenSshFilesAction({ t, openSshFiles }) {
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', {
          type: 'button',
          className: 'dsh-ssh-folders-action',
          title: t('files.openAction'),
          'aria-label': t('files.openAction'),
          onClick: openSshFiles,
        },
        h(SshFoldersIcon, { size: 16, color: 'currentColor' }),
        h('span', null, t('files.openAction'))))
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, ja }), 'ssh-folders: dictionaries')
        const t = ctx.locale.bind(NS)
        startRemoteWorkspaceIcons(ctx)
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: FILES_ID,
          kind: FILES_KIND,
          keepMounted: true,
          title: () => t('files.title'),
          guide: [{
            id: 'ssh-files',
            order: 30,
            title: () => t('files.title'),
            description: () => t('files.description'),
            icon: SshFoldersIcon,
          }],
        }), 'ssh-folders: files type')
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: PREVIEW_ID,
          kind: PREVIEW_KIND,
          keepMounted: true,
          patterns: ['dsh-resource://ssh-file/[\\s\\S]+'],
          canOpen: address => parseAddress(address) !== undefined,
          title: address => {
            const parsed = parseAddress(address)
            return parsed === undefined
              ? t('preview.title')
              : `${basenameOf(parsed.path)} — ${parsed.displayName}`
          },
        }), 'ssh-folders: preview type')
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: FILES_ID,
          locale: NS,
        }, SshFilesPage)), 'ssh-folders: files body')
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: PREVIEW_ID,
          locale: NS,
        }, SshFilePreview)), 'ssh-folders: preview body')
        ctx.effect(() => ctx.slots.inject('sidebar.right.tab.files.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.files.actions',
          id: 'ssh-folders-open',
          order: 5,
          locale: NS,
          inject: () => ({ openSshFiles: () => { ctx.sidebarRight.openTab(FILES_KIND, {}) } }),
        }, OpenSshFilesAction)), 'ssh-folders: files action')
      },
    }
  },
})
