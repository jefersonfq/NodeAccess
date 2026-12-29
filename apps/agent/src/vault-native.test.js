'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { once } = require('node:events')
const { setTimeout: pause } = require('node:timers/promises')
const { serve, endpoint, packet, readOne } = require('./vault-native')

test('vault bridge authenticates local IPC, splits bounded frames, correlates once and closes on agent loss', async () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'na-v-'))
  const origin = 'https://vault.example.test'
  const file = endpoint(origin, dir)
  const ws = new EventEmitter(), frames = []
  ws.readyState = 1
  ws.send = raw => frames.push(JSON.parse(raw))
  const send = serve(ws, origin, 42, dir)
  try {
    for (let i = 0; i < 100 && !fs.existsSync(file); i++) await pause(10)
    const { pipe, secret } = JSON.parse(fs.readFileSync(file, 'utf8'))
    const call = (value) => new Promise((resolve, reject) => {
      const socket = net.connect(pipe, () => {
        const bytes = packet(value)
        socket.write(bytes.subarray(0, 2))
        socket.write(bytes.subarray(2))
      })
      readOne(socket, resolve, reject)
      socket.on('error', reject)
      socket.on('end', () => resolve(null))
    })
    assert.equal(await call({ type: 'detect', secret: 'incorrect' }), null)
    assert.deepEqual(await call({ type: 'detect', secret }), { agentId: 42 })
    assert.equal(await call({ type: 'relay', secret, agentId: 99, box: 'no' }), null)
    assert.equal(frames.length, 0)
    const answer = call({ type: 'relay', secret, agentId: 42, box: 'x'.repeat(205000) })
    for (let i = 0; i < 100 && frames.length < 2; i++) await pause(10)
    assert.deepEqual(frames.map(x => [x.index, x.final]), [[0, false], [1, true]])
    assert.equal(frames[0].id, frames[1].id)
    send({ id: frames[0].id, index: 0, final: false, data: 'seal' })
    send({ id: frames[0].id, index: 1, final: true, data: 'ed' })
    assert.deepEqual(await answer, { box: 'sealed' })
    const client = net.connect(pipe)
    await once(client, 'connect')
    const closed = once(client, 'close')
    ws.emit('close')
    await closed
    assert.equal(fs.existsSync(file), false)
  } finally {
    ws.emit('close')
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('Linux native host confines registration to the test profile and validates caller and portal', { skip: process.platform !== 'linux' }, async t => {
  const { spawn, execFileSync } = require('node:child_process')
  const home = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'v-'))
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, 'xdg') }
  const dir = path.join(home, '.nodeaccess-vault')
  const id = 'a'.repeat(32)
  const caller = 'chrome-extension://' + id + '/'
  const origin = 'https://vault.example.test'
  const ws = new EventEmitter()
  ws.readyState = 1
  t.after(() => {
    ws.emit('close')
    fs.rmSync(home, { recursive: true, force: true })
  })
  const options = { env, cwd: __dirname, timeout: 8000 }
  execFileSync(process.execPath, ['-e', "require('./vault-native').install(process.argv[1], process.execPath)", id], options)
  for (const browser of ['google-chrome', 'microsoft-edge', 'chromium']) {
    const file = path.join(env.XDG_CONFIG_HOME, browser, 'NativeMessagingHosts', 'com.nodeaccess.vault.json')
    assert.equal(fs.statSync(file).mode & 0o777, 0o600)
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.deepEqual(manifest.allowed_origins, [caller])
    assert.equal(manifest.path, process.execPath)
  }
  serve(ws, origin, 42, dir)
  for (let i = 0; i < 150 && !fs.existsSync(endpoint(origin, dir)); i++) await pause(10)
  assert.ok(fs.existsSync(endpoint(origin, dir)))
  async function detect(source, portal) {
    const child = spawn(process.execPath, ['index.js', source], options)
    const output = []
    child.stdout.on('data', part => output.push(part))
    child.stdin.on('error', error => assert.equal(error.code, 'EPIPE'))
    child.stdin.end(packet({ type: 'detect', origin: portal }))
    const [status] = await once(child, 'close')
    return { status, data: Buffer.concat(output) }
  }
  const denied = { status: 1, data: Buffer.alloc(0) }
  assert.deepEqual(await detect(caller.replace(id, 'b'.repeat(32)), origin), denied)
  assert.deepEqual(await detect(caller, 'http://vault.example.test'), denied)
  assert.deepEqual(await detect(caller, origin + '/path'), denied)
  assert.deepEqual(await detect(caller, origin), { status: 0, data: packet({ agentId: 42 }) })
})
