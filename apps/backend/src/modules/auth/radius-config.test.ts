import { afterEach, describe, expect, it } from 'vitest'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { RadiusConfiguration } from './radius-config.js'

const entry = { tenantId: 7, address: '127.0.0.1', port: 1812, secret: 'synthetic-radius-secret-32-bytes!!' }
const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
function file(contents: string): string {
  const root = resolve('.tmp')
  mkdirSync(root, { recursive: true })
  const directory = mkdtempSync(join(root, 'radius-config-test-'))
  directories.push(directory)
  const filename = join(directory, 'radius.json')
  writeFileSync(filename, contents, { mode: 0o600 })
  return filename
}

describe('server-managed RADIUS configuration', () => {
  it('is opt-in, isolates tenants and freezes copied entries', () => {
    expect(RadiusConfiguration.fromFile().has(7)).toBe(false)
    const input = { ...entry }
    const config = RadiusConfiguration.fromEntries([input])
    input.address = '10.0.0.99'
    expect(config.has(7)).toBe(true)
    expect(config.get(7)).toEqual({ ...entry, timeoutMs: 3_000 })
    expect(config.get(8)).toBeUndefined()
    expect(Object.isFrozen(config.get(7))).toBe(true)
  })

  it.each(['10.0.0.1', '172.16.0.1', '172.31.255.254', '192.168.1.1', '127.255.255.254'])(
    'allows literal private/loopback address %s', address => {
      expect(RadiusConfiguration.fromEntries([{ ...entry, address }]).get(7)?.address).toBe(address)
    },
  )

  it.each([
    { address: 'example.test' }, { address: '192.168.1.01' }, { address: '8.8.8.8' },
    { address: '172.15.0.1' }, { address: '172.32.0.1' }, { address: '169.254.169.254' },
    { address: '::1' }, { address: '0.0.0.0' }, { address: '192.168.1.1\n' },
    { tenantId: 0 }, { tenantId: 1.5 }, { tenantId: '7' }, { tenantId: Number.MAX_SAFE_INTEGER + 1 },
    { port: 0 }, { port: 65_536 }, { port: '1812' }, { port: 1812.5 },
    { timeoutMs: 499 }, { timeoutMs: 5001 }, { timeoutMs: '3000' },
    { secret: 'x'.repeat(31) }, { secret: 'x'.repeat(129) }, { secret: ' '.repeat(32) },
    { secret: 'á'.repeat(32) }, { secret: 'x'.repeat(32) + '\n' },
    { unexpected: 'field' },
  ])('rejects invalid settings without leaking diagnostics: %j', override => {
    expect(() => RadiusConfiguration.fromEntries([{ ...entry, ...override }])).toThrow('RADIUS_CONFIGURATION_INVALID')
  })

  it('rejects wrong shapes, inherited fields, duplicate tenants and excessive entries', () => {
    for (const value of [null, {}, '[]', [null], [Object.create(entry)], [entry, entry],
      Array.from({ length: 257 }, (_, index) => ({ ...entry, tenantId: index + 1 }))]) {
      expect(() => RadiusConfiguration.fromEntries(value)).toThrow('RADIUS_CONFIGURATION_INVALID')
    }
    expect(RadiusConfiguration.fromEntries(Array.from({ length: 256 }, (_, index) => ({ ...entry, tenantId: index + 1 }))).has(256)).toBe(true)
    expect(RadiusConfiguration.fromEntries([{ ...entry, timeoutMs: 500 }, { ...entry, tenantId: 8, timeoutMs: 5000 }]).get(8)?.timeoutMs).toBe(5000)
  })

  it('reads only the bounded private regular file and rejects symlinks/directories', () => {
    const filename = file(JSON.stringify([entry]))
    expect(RadiusConfiguration.fromFile(filename).get(7)).toEqual({ ...entry, timeoutMs: 3000 })
    const link = `${filename}.link`
    symlinkSync(filename, link)
    expect(() => RadiusConfiguration.fromFile(link)).toThrow('RADIUS_CONFIGURATION_INVALID')
    expect(() => RadiusConfiguration.fromFile(directories[0])).toThrow('RADIUS_CONFIGURATION_INVALID')
    expect(() => RadiusConfiguration.fromFile(`${filename}.missing`)).toThrow('RADIUS_CONFIGURATION_INVALID')
  })

  it.each([0o640, 0o604, 0o644, 0o660])('rejects permissions %i', mode => {
    const filename = file(JSON.stringify([entry]))
    chmodSync(filename, mode)
    expect(() => RadiusConfiguration.fromFile(filename)).toThrow('RADIUS_CONFIGURATION_INVALID')
  })

  it('bounds file bytes and keeps JSON/filename/secret details out of errors', () => {
    for (const content of ['', ' '.repeat(65_537), '{"secret":"private-synthetic-value"', JSON.stringify({ ...entry })]) {
      const filename = file(content)
      let error: unknown
      try { RadiusConfiguration.fromFile(filename) } catch (caught) { error = caught }
      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe('RADIUS_CONFIGURATION_INVALID')
      expect((error as Error).message).not.toContain(filename)
      expect((error as Error).message).not.toContain('private-synthetic-value')
    }
    expect(() => RadiusConfiguration.fromFile('')).toThrow('RADIUS_CONFIGURATION_INVALID')
    expect(() => RadiusConfiguration.fromFile('bad\0path')).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
})
