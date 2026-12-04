import { afterEach, describe, expect, it } from 'vitest'
import { clearRemoteFile, copyRemoteFile, getRemoteFile } from './sftp-clipboard'
const file = { hostId: 1, path: '/a', name: 'a', size: 1, scope: '1:2' }
afterEach(clearRemoteFile)
describe('remote file clipboard', () => {
  it('requires the same access context and matching drag token', () => {
    const token = copyRemoteFile(file)
    expect(getRemoteFile('1:2', token)).toEqual(file)
    expect(getRemoteFile('2:2', token)).toBeNull()
    expect(getRemoteFile('1:3', token)).toBeNull()
    expect(getRemoteFile('1:2', 'forged')).toBeNull()
    expect(getRemoteFile('', token)).toBeNull()
  })
  it('copies metadata, invalidates older tokens and clears on request', () => {
    const original = { ...file }
    const old = copyRemoteFile(original)
    original.path = '/changed'
    expect(getRemoteFile('1:2')?.path).toBe('/a')
    copyRemoteFile(file)
    expect(getRemoteFile('1:2', old)).toBeNull()
    clearRemoteFile()
    expect(getRemoteFile('1:2')).toBeNull()
  })
})
