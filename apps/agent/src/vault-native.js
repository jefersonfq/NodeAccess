'use strict'
const net = require('node:net')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { randomBytes, randomUUID, createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const host = 'com.nodeaccess.vault'
const home = path.join(os.homedir(), '.nodeaccess-vault')
const config = path.join(home, host + '.json')
const windows = process.platform === 'win32'
const endpoint = (origin, dir) => path.join(dir, createHash('sha256').update(origin).digest('hex').slice(0, 16) + '.json')
const validId = id => /^[a-p]{32}$/.test(id)
function privateHome(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const stat = fs.lstatSync(dir)
  if (!stat.isDirectory() || (!windows && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) throw Error('Unsafe vault directory')
}
function install(id, executable) {
  if (!validId(id) || !path.isAbsolute(executable)) throw Error('Invalid extension or executable')
  privateHome(home)
  const manifest = JSON.stringify({ name: host, description: 'VaultNAccess', path: executable, type: 'stdio', allowed_origins: ['chrome-extension://' + id + '/'] })
  fs.writeFileSync(config, manifest, { mode: 0o600 })
  if (windows) {
    for (const vendor of ['Google\\Chrome', 'Microsoft\\Edge']) {
      execFileSync(path.join(process.env.SystemRoot, 'System32', 'reg.exe'), ['add', 'HKCU\\Software\\' + vendor + '\\NativeMessagingHosts\\' + host, '/ve', '/t', 'REG_SZ', '/d', config, '/f'], { stdio: 'ignore' })
    }
  } else {
    const mac = process.platform === 'darwin'
    const base = mac ? path.join(os.homedir(), 'Library/Application Support') : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config')
    for (const browser of mac ? ['Google/Chrome', 'Microsoft Edge', 'Chromium'] : ['google-chrome', 'microsoft-edge', 'chromium']) {
      const dir = path.join(base, browser, 'NativeMessagingHosts')
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
      fs.writeFileSync(path.join(dir, host + '.json'), manifest, { mode: 0o600 })
    }
  }
}
function packet(value) {
  const body = Buffer.from(JSON.stringify(value))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(body.length)
  return Buffer.concat([length, body])
}
// Exactly one bounded message per native invocation or local connection.
function readOne(stream, done, fail) {
  let size = 0, total = 0
  const chunks = []
  function receive(chunk) {
    total += chunk.length
    if (total > 980000) return fail()
    chunks.push(chunk)
    if (!size && total >= 4) size = Buffer.concat(chunks).readUInt32LE(0) + 4
    if (!size || total < size) return
    stream.off('data', receive)
    if (total !== size) return fail()
    try { done(JSON.parse(Buffer.concat(chunks).subarray(4).toString())) } catch { fail() }
  }
  stream.on('data', receive)
}
function serve(ws, origin, agentId, dir = home) {
  privateHome(dir)
  const name = randomBytes(12).toString('hex')
  const pipe = windows ? '\\\\.\\pipe\\nodeaccess-vault-' + name : path.join(dir, name)
  const secret = randomBytes(32).toString('hex')
  const file = endpoint(origin, dir)
  const pending = new Map(), clients = new Set()
  const server = net.createServer(socket => {
    clients.add(socket)
    const id = randomUUID()
    socket.once('close', () => { clients.delete(socket); pending.delete(id) })
    socket.on('error', () => socket.destroy())
    socket.setTimeout(20000, () => socket.destroy())
    readOne(socket, msg => {
      if (msg.secret !== secret || ws.readyState !== 1 || ws.bufferedAmount > 1000000) return socket.destroy()
      if (msg.type === 'detect') return socket.end(packet({ agentId }))
      if (msg.type !== 'relay' || msg.agentId !== agentId || typeof msg.box !== 'string' || msg.box.length > 960000 || !/^[a-zA-Z0-9._-]+$/.test(msg.box)) return socket.destroy()
      pending.set(id, { socket, next: 0, data: '' })
      for (let at = 0; at < msg.box.length; at += 192000) {
        ws.send(JSON.stringify({ type: 'vault_request', id, index: at / 192000, final: at + 192000 >= msg.box.length, data: msg.box.slice(at, at + 192000) }))
      }
    }, () => socket.destroy())
  })
  server.maxConnections = 8
  server.on('error', () => server.close())
  server.listen(pipe, () => {
    try {
      fs.writeFileSync(file + name, JSON.stringify({ pipe, secret }), { mode: 0o600, flag: 'wx' })
      fs.renameSync(file + name, file)
    } catch { server.close() }
  })
  ws.once('close', () => {
    server.close()
    for (const socket of clients) socket.destroy()
    try { if (JSON.parse(fs.readFileSync(file, 'utf8')).secret === secret) fs.unlinkSync(file) } catch { /* stale discovery fails closed */ }
  })
  return msg => {
    const entry = pending.get(msg.id)
    if (!entry || msg.index !== entry.next || typeof msg.data !== 'string' || entry.data.length + msg.data.length > 960000) return
    entry.next++
    entry.data += msg.data
    if (msg.final) {
      pending.delete(msg.id)
      entry.socket.end(packet({ box: entry.data }))
    }
  }
}
function native(caller) {
  const fail = () => process.exit(1)
  const allowed = JSON.parse(fs.readFileSync(config, 'utf8')).allowed_origins
  if (!/^chrome-extension:\/\/[a-p]{32}\/$/.test(caller) || !allowed.includes(caller)) return fail()
  setTimeout(fail, 22000).unref()
  readOne(process.stdin, msg => {
    process.stdin.pause()
    if (typeof msg.origin !== 'string' || new URL(msg.origin).origin !== msg.origin || !msg.origin.startsWith('https://')) return fail()
    const { pipe, secret } = JSON.parse(fs.readFileSync(endpoint(msg.origin, home), 'utf8'))
    const socket = net.connect(pipe, () => socket.write(packet({ ...msg, secret })))
    socket.on('error', fail)
    readOne(socket, value => process.stdout.write(packet(value), () => process.exit(0)), fail)
  }, fail)
}
module.exports = { install, native, serve, packet, readOne, endpoint }
