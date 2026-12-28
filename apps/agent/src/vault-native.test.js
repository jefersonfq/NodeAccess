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
