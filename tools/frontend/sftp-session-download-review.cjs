const assert = require('node:assert/strict')
const fs = require('node:fs')

/** UI integration with the production channel/service and synthetic protocol replies; no SSH claim. */
module.exports = async function reviewSessionDownloads({ page, fresh, menu, row, changeTenant, downloads, out }) {
  const binaryName = 'sessão ação.bin'
  const emptyName = 'sessão vazio.bin'
  const binary = Buffer.from(Array.from({ length: 65537 }, (_, index) => index % 256))
  let saves = 0
  const onDownload = () => saves++
  page.on('download', onDownload)
  const restBefore = downloads.length
  async function install() {
    await fresh()
    await page.evaluate(async ({ binaryName, emptyName }) => {
      const channel = await import('/src/services/terminal-sftp-channel.service.ts')
      const provides = document.querySelector('#app').__vue_app__._context.provides
      const pinia = Reflect.ownKeys(provides).map(key => provides[key]).find(value => value?._s?.has?.('terminals'))
      if (!pinia) throw new Error('Terminal store unavailable to synthetic download test')
      const bytes = Uint8Array.from({ length: 65537 }, (_, index) => index % 256)
      const fixtures = new Map([[binaryName, bytes], [emptyName, new Uint8Array()]])
      const fixture = window.__sessionDownloadFixture = { mode: 'normal', calls: [], held: [], active: new Map(), owner: 0 }
      const entries = [...fixtures].map(([name, data]) => ({ name, path: '/' + name, type: 'file', size: data.length, permissions: 'rw-r--r--', owner: 1000, group: 1000, modifiedAt: '2026-12-04T00:00:00Z' }))
      fixture.register = (capable = true) => {
        const owner = ++fixture.owner
        const unregister = channel.registerTerminalSftpChannel(777, raw => {
          const request = JSON.parse(raw)
          fixture.calls.push({ owner, ...request })
          const reply = result => channel.handleTerminalSftpResult(777, { type: 'sftp_result', requestId: request.requestId, ok: true, ...result })
          const respond = async () => {
            if (request.type === 'sftp_home') return reply({ home: '/' })
            if (request.type === 'sftp_list') return reply({ entries, path: '/' })
            if (request.type !== 'sftp_download') return reply({ ok: false, code: 'SFTP_OPERATION_FAILED' })
            if (request.operation === 'cancel') { fixture.active.delete(request.downloadId); return reply({}) }
            if (request.operation === 'start') {
              if (fixture.mode === 'denied') return reply({ ok: false, code: 'FILE_ACCESS_DENIED' })
              if (fixture.mode === 'limit') return reply({ ok: false, code: 'FILE_TOO_LARGE' })
              const data = fixtures.get(request.path.slice(1)), downloadId = crypto.randomUUID()
              if (!data) throw new Error('Unknown synthetic download')
              fixture.active.set(downloadId, data)
              return reply({ downloadId, size: data.length, offset: 0 })
            }
            const data = fixture.active.get(request.downloadId)
            if (!data) return reply({ ok: false, code: 'FILE_DOWNLOAD_INVALID' })
            const chunk = data.slice(request.offset, request.offset + 65536)
            const offset = request.offset + chunk.length, eof = offset === data.length
            const hashBytes = await crypto.subtle.digest('SHA-256', data)
            const hash = [...new Uint8Array(hashBytes)].map(byte => byte.toString(16).padStart(2, '0')).join('')
            const complete = () => reply({ downloadId: request.downloadId, size: data.length, offset, eof,
              data: btoa(Array.from(chunk, byte => String.fromCharCode(byte)).join('')), hash })
            if (fixture.mode === 'hold' && request.offset === 65536) fixture.held.push(complete)
            else complete()
          }
          void respond()
        }, { download: capable })
        return unregister
      }
      fixture.unregister = fixture.register()
      fixture.replace = () => {
        const old = fixture.unregister
        fixture.unregister = fixture.register()
        old()
      }
      fixture.release = () => { for (const done of fixture.held.splice(0)) done() }
      pinia._s.get('terminals').tabs = [{ id: 'synthetic-session-download', hostId: 10, tenantId: 1, sessionId: 777, name: 'Origem', status: 'connected' }]
    }, { binaryName, emptyName })
    await row(binaryName).waitFor()
    await row(emptyName).waitFor()
  }
  async function mode(value) { await page.evaluate(value => { window.__sessionDownloadFixture.mode = value }, value) }
  async function save(name) {
    const [download] = await Promise.all([page.waitForEvent('download'), menu(name, 'Download')])
    assert.equal(download.suggestedFilename(), name)
    const path = out + '/' + name
    await download.saveAs(path)
    assert.ok(fs.readFileSync(path).equals(name === binaryName ? binary : Buffer.alloc(0)), 'Session download must preserve all binary bytes')
  }
  async function heldDownload() {
    await mode('hold')
    await menu(binaryName, 'Download')
    await page.waitForFunction(() => window.__sessionDownloadFixture.held.length === 1)
    await page.getByText(/99%/).last().waitFor()
  }
  async function noSaveAfterRelease(before) {
    await page.evaluate(() => window.__sessionDownloadFixture.release())
    await page.waitForTimeout(200)
    assert.equal(saves, before, 'Failed or stale session download must not save a Blob')
  }
  try {
    await install()
    await save(binaryName)
    await save(emptyName)
    const requests = await page.evaluate(() => window.__sessionDownloadFixture.calls.filter(call => call.type === 'sftp_download'))
    assert.deepEqual(requests.filter(call => call.operation === 'next').map(call => call.offset), [0, 65536, 0])
    assert.ok(requests.every(call => call.owner === 1), 'One captured transport owns the entire download')
    const savedBeforeFailure = saves
    await mode('denied')
    await menu(binaryName, 'Download')
    await page.getByText('Não foi possível baixar pela sessão SSH. Verifique se ela continua conectada e se você pode ler o arquivo. Nenhuma conexão direta alternativa foi aberta.', { exact: true }).waitFor()
    await mode('limit')
    await menu(binaryName, 'Download')
    await page.getByText('Downloads pela sessão têm limite de 32 MiB nesta versão.', { exact: true }).waitFor()
    await page.evaluate(() => {
      const fixture = window.__sessionDownloadFixture
      fixture.unregister()
      fixture.unregister = fixture.register(false)
    })
    await menu(binaryName, 'Download')
    await page.getByText('O download pela sessão não está disponível. Reconecte o terminal após atualizar o gateway.', { exact: true }).waitFor()
    assert.equal(saves, savedBeforeFailure)
    assert.equal(await page.evaluate(() => window.__sessionDownloadFixture.calls.filter(call => call.owner === 2 && call.type === 'sftp_download').length), 0)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: out + '/screenshots/session-unavailable-mobile.png' })
    await page.setViewportSize({ width: 1440, height: 1000 })

    await install()
    const beforeReplacement = saves
    await heldDownload()
    await page.evaluate(() => window.__sessionDownloadFixture.replace())
    await page.getByText('Não foi possível baixar pela sessão SSH. Verifique se ela continua conectada e se você pode ler o arquivo. Nenhuma conexão direta alternativa foi aberta.', { exact: true }).waitFor()
    await noSaveAfterRelease(beforeReplacement)
    assert.equal(await page.evaluate(() => window.__sessionDownloadFixture.calls.filter(call => call.owner === 2 && call.type === 'sftp_download').length), 0, 'Old download must neither continue nor cancel on replacement owner')
    await mode('normal')
    await save(emptyName)

    await install()
    const beforeTenant = saves
    await heldDownload()
    await page.setViewportSize({ width: 390, height: 844 })
    const box = await page.locator('[data-sftp-file-manager]').boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= 391, 'Session download progress must fit mobile')
    await page.screenshot({ path: out + '/screenshots/session-progress-mobile.png' })
    await changeTenant()
    await page.waitForFunction(() => window.__sessionDownloadFixture.calls.some(call => call.operation === 'cancel'))
    const cancelled = await page.evaluate(() => {
      const calls = window.__sessionDownloadFixture.calls
      return { owners: calls.filter(call => call.type === 'sftp_download').map(call => call.owner), cancels: calls.filter(call => call.operation === 'cancel').length, active: window.__sessionDownloadFixture.active.size }
    })
    assert.equal(cancelled.cancels, 1)
    assert.equal(cancelled.active, 0)
    assert.ok(cancelled.owners.every(owner => owner === 1), 'Cancel must release its original channel handle')
    await noSaveAfterRelease(beforeTenant)
    assert.equal(downloads.length, restBefore, 'Session download must never fall back to HTTP')
    return { sessionDownloadBinary: true, sessionDownloadEmpty: true, sessionDownloadUnicode: true, sessionDownloadErrors: true, sessionDownloadOldCapability: true,
      sessionDownloadOwner: true, sessionDownloadContextCancel: true, sessionDownloadNoRestFallback: true, sessionDownloadProgressMobile: true }
  } finally {
    page.off('download', onDownload)
    await page.evaluate(() => { window.__sessionDownloadFixture?.unregister(); window.__sessionDownloadFixture?.release() }).catch(() => {})
    await page.setViewportSize({ width: 1440, height: 1000 })
  }
}
