const assert = require('node:assert/strict')
const fs = require('node:fs')
const crypto = require('node:crypto')
const { chromium } = require('playwright')
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { attachBrowserCoverage } = require('../coverage/playwright-coverage.cjs')

module.exports = async function reviewSftpTransfers({ frontend = process.env.FRONTEND_BASE || 'http://127.0.0.1:5191' } = {}) {
  const out = process.env.SFTP_TRANSFER_REPORT_DIR || artifactPath('nodeaccess-sftp-transfers')
  fs.mkdirSync(out + '/screenshots', { recursive: true })
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  const payload = { sub: '20', userId: 20, tenantId: 1, role: 'admin', stage: 'authenticated', isPlatformAdmin: false, canManageHosts: true, canViewLiveSessions: false, exp: Math.floor(Date.now() / 1000) + 3600 }
  const token = 'e30.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.synthetic'
  await context.addInitScript(token => {
    localStorage.setItem('na_access_token', token)
    localStorage.setItem('na_refresh_token', 'synthetic-only')
    localStorage.setItem('nodeaccess_locale', 'pt-BR')
  }, token)
  const page = await context.newPage()
  const captureDirectory = process.env.BROWSER_COVERAGE_DIR
  const captureFilesBefore = new Set(captureDirectory && fs.existsSync(captureDirectory) ? fs.readdirSync(captureDirectory) : [])
  let flushCoverage = await attachBrowserCoverage(page, browser)
  let freshCount = 0
  const errors = []
  const uploads = []
  const transfers = new Map()
  const durableCalls = []
  const downloads = []
  let downloadEvents = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('download', () => downloadEvents++)
  const sourceName = 'binário ação.bin'
  const original = Buffer.from(Array.from({ length: 513 }, (_, index) => index % 256))
  const files = new Map([['10:/' + sourceName, original], ['10:/vazio.bin', Buffer.alloc(0)]])
  const dirs = { 10: ['/', '/destino', '/outro'], 11: ['/', '/pasta alvo', '/falha', '/stale'] }
  const hosts = [10, 11].map(id => ({ id, tenantId: 1, name: id === 10 ? 'Origem' : 'Destino', ip: '192.0.2.' + id, port: 22, sshUser: 'fixture', authType: 'password', accessProtocol: 'ssh', connectionMode: 'direct', scope: 'global', accessPermissions: { view: true, connect: true, edit: false, admin: false } }))
  let failDownload = false
  let denyUpload = false
  let holdDownload = false
  let releaseDownload
  let downloadHeld
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: status === 204 ? '' : JSON.stringify(body) })
  function entries(hostId, directory) {
    const prefix = directory === '/' ? '/' : directory + '/'
    const result = []
    for (const folder of dirs[hostId] || []) {
      if (folder !== directory && folder.startsWith(prefix) && !folder.slice(prefix.length).includes('/')) result.push({ name: folder.slice(prefix.length), path: folder, type: 'directory', size: 0 })
    }
    for (const [key, bytes] of files) {
      const prefixKey = hostId + ':' + prefix
      if (!key.startsWith(prefixKey)) continue
      const name = key.slice(prefixKey.length)
      if (name.includes('/')) continue
      result.push({ name, path: prefix + name, type: 'file', size: bytes.length })
    }
    return result.map(entry => ({ ...entry, permissions: entry.type === 'directory' ? 'rwxr-xr-x' : 'rw-r--r--', owner: 1000, group: 1000, modifiedAt: '2026-12-04T00:00:00Z' }))
  }
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/refresh') return json(route, 200, { accessToken: token })
    if (path === '/hosts/by-ids') return json(route, 200, hosts)
    if (path === '/hosts') return json(route, 200, { data: hosts, total: 2, page: 1, limit: 20 })
    if (/^\/hosts\/\d+$/.test(path)) return json(route, 200, hosts.find(host => path.endsWith('/' + host.id)))
    if (path === '/hosts/sidebar-bootstrap') return json(route, 200, { summary: { all: 2, folders: {}, groups: {}, tags: {} }, folders: [], groups: [], tags: [] })
    if (path === '/users/me/preferences') return json(route, 200, null)
    if (path === '/features') return json(route, 200, { integrationProviders: {}, agentsLicensed: false, multiConnect: true })
    if (path === '/settings') return json(route, 200, { tenant: { id: 1, name: 'Synthetic lab', slug: 'lab' }, tenantSettings: { manualEnabled: false }, license: { maxHosts: 20, maxUsers: 20, featureEntitlements: {}, integrationEntitlements: {} }, sessionLimits: {}, passwordPolicy: {}, sftpPolicy: {} })
    if (path === '/sessions/access-map') return json(route, 200, { hosts: [], totals: {}, refreshAfterSeconds: 30 })
    const match = path.match(/^\/sftp\/(\d+)\/(.+)$/)
    if (!match) return json(route, 200, [])
    const hostId = Number(match[1]), operation = match[2], filePath = url.searchParams.get('path') || '/'
    if (operation === 'transfers' && request.method() === 'POST') {
      const input = request.postDataJSON()
      assert.ok(request.headers()['idempotency-key'], 'Durable creation requires idempotency')
      const row = { transferId: crypto.randomUUID(), revision: 0, state: 'created', expectedBytes: input.size, confirmedBytes: 0,
        requestedPath: input.directory.replace(/\/$/, '') + '/' + input.name, finalPath: null, errorCode: null,
        cleanupStatus: 'pending', sameSession: true, actions: { send: true, resume: false, publish: false, cancel: true, cleanup: false, inspect: true } }
      transfers.set(row.transferId, { row, hostId, bytes: Buffer.alloc(0), chunks: [] })
      return json(route, 201, row)
    }
    if (operation.startsWith('transfers/')) {
      const [, id, action, index] = operation.split('/')
      const transfer = transfers.get(id)
      assert.ok(transfer && transfer.hostId === hostId, 'Transfer belongs to the destination host')
      const { row } = transfer
      durableCalls.push({ id, action: action || 'get', method: request.method() })
      if (request.method() === 'GET') return json(route, 200, action === 'chunks' ? { chunks: transfer.chunks } : row)
      if (denyUpload && (action === 'content' || action === 'prepare')) return json(route, 403, { code: 'SFTP_PERMISSION_DENIED', message: 'Permissão negada pelo servidor SFTP.' })
      if (action === 'content' || action === 'chunks') {
        assert.equal(Number(url.searchParams.get('revision')), row.revision)
        const body = request.postDataBuffer()
        let bytes = body
        if (action === 'content') {
          assert.match(request.headers()['content-type'], /^multipart\/form-data;.*boundary=/, 'Durable relay must send multipart, not JSON')
          const boundary = request.headers()['content-type'].match(/boundary=(.+)$/)[1]
          const start = body.indexOf(Buffer.from('\r\n\r\n')) + 4
          const end = body.lastIndexOf(Buffer.from('\r\n--' + boundary))
          assert.ok(start >= 4 && end >= start)
          bytes = body.subarray(start, end)
        } else {
          assert.equal(Number(index), transfer.chunks.length)
          assert.equal(Number(url.searchParams.get('offset')), transfer.bytes.length)
          assert.equal(url.searchParams.get('hash'), crypto.createHash('sha256').update(bytes).digest('hex'))
          assert.ok(bytes.length <= 1024 * 1024)
          transfer.chunks.push({ index: Number(index), offset: transfer.bytes.length, size: bytes.length, hash: url.searchParams.get('hash') })
        }
        assert.ok(!files.has(hostId + ':' + row.requestedPath), 'Receiving must not publish final destination')
        transfer.bytes = Buffer.concat([transfer.bytes, bytes]); row.confirmedBytes = transfer.bytes.length
        row.state = action === 'content' ? 'ready' : 'paused'; row.actions.publish = action === 'content'; row.actions.resume = true
      } else {
        const input = request.postDataJSON()
        assert.equal(input.revision, row.revision)
        if (action === 'prepare') { row.state = 'paused'; row.actions.resume = true }
        if (action === 'finish') { assert.equal(transfer.bytes.length, row.expectedBytes); row.state = 'ready'; row.actions.publish = true }
        if (action === 'publish') {
          assert.equal(input.conflictPolicy, 'fail', 'Publication must forbid overwrite')
          assert.equal(row.state, 'ready')
          if (files.has(hostId + ':' + row.requestedPath)) return json(route, 409, { message: 'Arquivo já existe' })
          files.set(hostId + ':' + row.requestedPath, Buffer.from(transfer.bytes))
          uploads.push({ hostId, path: row.requestedPath, bytes: Buffer.from(transfer.bytes), exclusive: 'true', durable: true })
          row.state = 'completed'; row.finalPath = row.requestedPath; row.actions.publish = false; row.actions.cleanup = true
        }
        if (action === 'cancel') { row.state = 'cancelled'; row.actions.cleanup = true }
        if (action === 'cleanup') { row.cleanupStatus = 'removed'; row.actions.cleanup = false }
      }
      row.revision++
      return json(route, 200, row)
    }
    if (operation === 'ping') return json(route, 200, { ok: true, home: '/' })
    if (operation === 'list') return json(route, 200, { path: filePath, entries: entries(hostId, filePath) })
    if (operation === 'download') {
      downloads.push({ hostId, path: filePath, bounded: url.searchParams.get('bounded') })
      if (holdDownload) { downloadHeld?.(); await new Promise(resolve => { releaseDownload = resolve }) }
      if (failDownload) return json(route, 403, { code: 'SFTP_PERMISSION_DENIED', message: 'Permissão negada pelo servidor SFTP.' })
      const bytes = files.get(hostId + ':' + filePath)
      if (!bytes) return json(route, 404, { message: 'Arquivo não encontrado' })
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'content-disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(filePath.split('/').at(-1)) }, body: bytes })
    }
    if (operation === 'upload') assert.fail('New transfer flows must use durable staging, never legacy upload')
    return json(route, 200, {})
  })
  const root = page.locator('[data-sftp-file-manager]')
  const dropZone = page.locator('[data-sftp-drop-zone]')
  const modal = page.locator('[data-sftp-transfer-modal]')
  const row = name => page.getByRole('row', { name, exact: true })
  async function fresh() {
    if (freshCount > 0) {
      await flushCoverage?.()
      flushCoverage = await attachBrowserCoverage(page, browser)
    }
    freshCount++
    await page.goto(frontend + '/files/10')
    await page.getByText('SFTP conectado', { exact: true }).waitFor()
    await row(sourceName).waitFor()
  }
  async function menu(name, action) {
    await row(name).getByRole('button', { name: 'Ações de ' + name, exact: true }).click()
    await page.locator('.n-dropdown-menu:visible').getByText(action, { exact: true }).click()
    await page.locator('.n-dropdown-menu').waitFor({ state: 'detached' })
  }
  async function closeModal() {
    await modal.getByRole('button', { name: 'Fechar', exact: true }).last().click()
    await modal.waitFor({ state: 'hidden' })
  }
  async function checkAndSend() {
    await modal.getByRole('button', { name: 'Listar e conferir destino', exact: true }).click()
    await modal.getByText(/Pasta acessível para leitura/).waitFor()
    await modal.getByRole('button', { name: 'Enviar arquivo', exact: true }).click()
    await modal.getByText(/Arquivo enviado para/).waitFor()
  }
  async function selectDestination(directory) {
    await modal.locator('.n-base-selection').click()
    await page.getByText('Destino · 192.0.2.11', { exact: true }).last().click()
    await modal.getByLabel('Pasta de destino (caminho absoluto)', { exact: true }).fill(directory)
  }
  async function changeTenant() {
    await page.evaluate(() => {
      const provides = document.querySelector('#app').__vue_app__._context.provides
      const pinia = Reflect.ownKeys(provides).map(key => provides[key]).find(value => value?._s?.has?.('auth'))
      if (!pinia) throw new Error('Auth store unavailable to context-isolation simulation')
      const auth = pinia._s.get('auth')
      auth.user = { ...auth.user, tenantId: 2 }
    })
  }
  try {
    await fresh()
    for (const name of [sourceName, 'vazio.bin']) {
      const [download] = await Promise.all([page.waitForEvent('download'), menu(name, 'Download')])
      assert.equal(download.suggestedFilename(), name)
      await download.saveAs(out + '/' + name)
      assert.ok(fs.readFileSync(out + '/' + name).equals(files.get('10:/' + name)))
    }
    const beforeError = downloadEvents
    failDownload = true
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/sftp/10/download' && response.status() === 403),
      menu(sourceName, 'Download'),
    ])
    await page.getByText(/Permissão negada pelo servidor SFTP/).last().waitFor()
    await page.waitForTimeout(200)
    assert.equal(downloadEvents, beforeError, 'A failed HTTP download must not save an error blob')
    failDownload = false
    for (const [eventType, name] of [['paste', 'colado.bin'], ['drop', 'arrastado.bin']]) {
      if (eventType === 'paste') {
        const box = await dropZone.boundingBox()
        assert.ok(box)
        await dropZone.click({ position: { x: 20, y: box.height - 20 } })
        assert.ok(await root.evaluate(element => element.contains(document.activeElement)), 'Clicking empty file area must retain keyboard paste focus')
      }
      await (eventType === 'paste' ? page.locator(':focus') : dropZone).evaluate((element, { eventType, name }) => {
        const data = new DataTransfer()
        data.items.add(new File([new Uint8Array([0, 1, 255, 128, 10])], name))
        element.dispatchEvent(eventType === 'paste' ? new ClipboardEvent('paste', { clipboardData: data, bubbles: true }) : new DragEvent('drop', { dataTransfer: data, bubbles: true }))
      }, { eventType, name })
      await row(name).waitFor()
      assert.ok(files.get('10:/' + name).equals(Buffer.from([0, 1, 255, 128, 10])))
      assert.equal(uploads.at(-1).exclusive, 'true')
    }
    const beforeUnsupportedPaste = uploads.length
    await root.evaluate(element => {
      const data = new DataTransfer()
      data.setData('text/plain', 'synthetic clipboard text')
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
    })
    await page.getByText('O navegador não disponibilizou arquivos. Use Upload ou arraste arquivos do computador.', { exact: true }).waitFor()
    assert.equal(uploads.length, beforeUnsupportedPaste, 'Text-only clipboard must offer fallback without upload')
    const beforeEditablePaste = uploads.length
    await root.evaluate(element => {
      const input = document.createElement('textarea')
      element.appendChild(input)
      const data = new DataTransfer()
      data.items.add(new File(['must not upload'], 'editable.txt'))
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
      input.remove()
    })
    await page.waitForTimeout(200)
    assert.equal(uploads.length, beforeEditablePaste, 'Paste inside an editable field must not upload')
    await menu(sourceName, 'Copiar arquivo')
    await row('destino').dblclick()
    await page.getByRole('button', { name: 'Colar arquivo', exact: true }).click()
    await modal.waitFor()
    await checkAndSend()
    assert.ok(files.get('10:/destino/' + sourceName).equals(original))
    await closeModal()
    await fresh()
    const transfer = await page.evaluateHandle(() => new DataTransfer())
    await row(sourceName).dispatchEvent('dragstart', { dataTransfer: transfer })
    const dragData = await transfer.evaluate(data => ({ types: data.types, values: data.types.map(type => data.getData(type)) }))
    assert.deepEqual(dragData.types, ['application/x-nodeaccess-file'])
    assert.match(dragData.values[0], /^[0-9a-f-]{36}$/)
    assert.ok(!dragData.values.join('').includes(token), 'Drag must never carry authorization credentials')
    await row('outro').dispatchEvent('drop', { dataTransfer: transfer })
    await modal.waitFor()
    assert.equal(await modal.getByLabel('Pasta de destino (caminho absoluto)', { exact: true }).inputValue(), '/outro')
    await checkAndSend()
    assert.ok(files.get('10:/outro/' + sourceName).equals(original))
    await closeModal()
    await fresh()
    await menu(sourceName, 'Enviar para…')
    await modal.waitFor()
    await selectDestination('/pasta alvo')
    const beforePreflight = uploads.length
    await modal.getByRole('button', { name: 'Listar e conferir destino', exact: true }).click()
    await modal.getByText(/Pasta acessível para leitura/).waitFor()
    assert.equal(uploads.length, beforePreflight, 'Preflight must not write files')
    await page.screenshot({ path: out + '/screenshots/checked-destination.png' })
    await modal.getByRole('button', { name: 'Enviar arquivo', exact: true }).click()
    await modal.getByText(/Arquivo enviado para/).waitFor()
    assert.ok(files.get('11:/pasta alvo/' + sourceName).equals(original))
    assert.equal(uploads.at(-1).hostId, 11)
    assert.equal(uploads.at(-1).exclusive, 'true')
    assert.equal(downloads.at(-1).bounded, 'true')
    await page.screenshot({ path: out + '/screenshots/send-to.png' })
    await closeModal()
    await menu(sourceName, 'Enviar para…')
    await modal.waitFor()
    await selectDestination('/pasta alvo')
    await modal.getByRole('button', { name: 'Listar e conferir destino', exact: true }).click()
    await modal.getByText(/Já existe um item com este nome/).waitFor()
    assert.ok(await modal.getByRole('button', { name: 'Enviar arquivo', exact: true }).isDisabled())
    await selectDestination('/falha')
    await modal.getByRole('button', { name: 'Listar e conferir destino', exact: true }).click()
    await modal.getByText(/Pasta acessível para leitura/).waitFor()
    denyUpload = true
    await modal.getByRole('button', { name: 'Enviar arquivo', exact: true }).click()
    await modal.getByText(/Permissão negada pelo servidor SFTP/).waitFor()
    assert.ok(!files.has('11:/falha/' + sourceName))
    denyUpload = false
    await page.setViewportSize({ width: 390, height: 844 })
    const box = await modal.boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= 391, 'Transfer modal must fit narrow screens')
    await page.screenshot({ path: out + '/screenshots/denied-mobile.png' })
    await closeModal()
    await page.setViewportSize({ width: 1440, height: 1000 })
    await menu(sourceName, 'Enviar para…')
    await modal.waitFor()
    await selectDestination('/stale')
    await modal.getByRole('button', { name: 'Listar e conferir destino', exact: true }).click()
    await modal.getByText(/Pasta acessível para leitura/).waitFor()
    holdDownload = true
    const held = new Promise(resolve => { downloadHeld = resolve })
    const beforeStale = uploads.length
    await modal.getByRole('button', { name: 'Enviar arquivo', exact: true }).click()
    await held
    await changeTenant()
    await modal.waitFor({ state: 'hidden' })
    releaseDownload()
    await page.waitForTimeout(500)
    assert.equal(uploads.length, beforeStale, 'Tenant change must not upload a downloaded file into another context')
    assert.ok(!files.has('11:/stale/' + sourceName))
    await fresh()
    const beforeStaleDownload = downloadEvents
    const nativeHeld = new Promise(resolve => { downloadHeld = resolve })
    await menu(sourceName, 'Download')
    await nativeHeld
    await changeTenant()
    const completedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/sftp/10/download')
    releaseDownload()
    await (await completedResponse).finished()
    await page.waitForTimeout(500)
    assert.equal(downloadEvents, beforeStaleDownload, 'Tenant change must not save an in-flight native download')
    const sessionDownloads = await require('./sftp-session-download-review.cjs')({ page, fresh, menu, row, changeTenant, downloads, out })
    assert.deepEqual(errors, [])
    assert.ok(durableCalls.some(call => call.action === 'chunks'), 'Local uploads must use resumable chunks')
    assert.ok(durableCalls.some(call => call.action === 'content'), 'Relay must use durable staging')
    assert.ok(uploads.every(upload => upload.durable), 'Every destination must be published without overwrite')
    const report = { durableCalls, durableNoOverwrite: true, ...sessionDownloads, captureRunId: process.env.BROWSER_COVERAGE_RUN_ID, passed: true, mockedApi: true, savedDownloadBytes: true, emptyDownload: true, failedDownloadNoFile: true, localPaste: true, emptyAreaPasteFocus: true, localDrop: true, editablePasteIgnored: true, remoteCopyPaste: true, internalFolderDrop: true, dragContainsOnlyOpaqueToken: true, crossHostRelayBytes: true, preflightReadOnly: true, conflict: true, writePermissionFailure: true, narrow: true, staleTenantStopsUpload: true, unsupportedPasteFallback: true, staleTenantStopsNativeDownload: true, screenshots: out + '/screenshots' }
    fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2))
    return report
  } catch (error) {
    await page.screenshot({ path: out + '/failure.png', fullPage: true })
    fs.writeFileSync(out + '/failure.json', JSON.stringify({ passed: false, message: error.message, pageErrors: errors }, null, 2))
    throw error
  } finally {
    releaseDownload?.()
    try { await context.close() } finally { await browser.close() }
    if (captureDirectory) {
      const reports = fs.readdirSync(captureDirectory).filter(name => name.startsWith('chromium-') && name.endsWith('.json') && !captureFilesBefore.has(name)).map(name => JSON.parse(fs.readFileSync(captureDirectory + '/' + name, 'utf8')))
      validateSftpCoverage(reports, process.env.BROWSER_COVERAGE_RUN_ID, freshCount)
    }
  }
}

function validateSftpCoverage(reports, captureRunId, expectedCaptures) {
  assert.equal(reports.length, expectedCaptures, 'Each SFTP navigation must preserve its browser capture')
  const executed = new Set()
  for (const report of reports) {
    assert.equal(report.captureRunId, captureRunId, 'SFTP capture must belong to the current run')
    for (const script of report.scripts) {
      const path = new URL(script.url).pathname
      for (const fn of script.functions) {
        if (fn.ranges.some(range => range.count > 0)) executed.add(path + ':' + fn.functionName)
      }
    }
  }
  for (const name of ['setup', 'browse', 'send']) assert.ok(executed.has('/src/components/SftpTransferModal.vue:' + name), 'Missing executed SFTP modal coverage: ' + name)
  for (const name of ['checkTransfer', 'transferRemoteFile']) assert.ok(executed.has('/src/services/sftp-transfer.ts:' + name), 'Missing executed SFTP relay coverage: ' + name)
  for (const name of ['downloadViaTerminalSftp', 'readChunk']) assert.ok(executed.has('/src/services/terminal-sftp-download.service.ts:' + name), 'Missing executed session download coverage: ' + name)
  assert.ok(executed.has('/src/services/terminal-sftp-channel.service.ts:terminalDownloadChannel'), 'Missing executed session channel coverage')
}
module.exports.validateSftpCoverage = validateSftpCoverage
