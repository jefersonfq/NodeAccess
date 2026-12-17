import { describe, expect, it } from 'vitest'
import { validateTransferInput, validateTransferName } from './sftp-transfer-state.js'

describe('durable upload path validation', () => {
  it.each(['\0', '\r', '\n'])('rejects control character %j in both remote path components', control => {
    expect(() => validateTransferName(`file${control}.txt`)).toThrow()
    expect(() => validateTransferInput(`/home/${control}test`, 'file.txt', 0)).toThrow()
  })
  it.each(['', '.', '..', 'part/file', 'part\\file'])('rejects non-basename %j', name => {
    expect(() => validateTransferName(name)).toThrow()
  })
  it('accepts Unicode basenames and absolute normalized directories, with byte limits', () => {
    expect(() => validateTransferInput('/home/test', 'relatório 🧪.txt', 0)).not.toThrow()
    expect(() => validateTransferInput('/', 'empty', 0)).not.toThrow()
    expect(() => validateTransferName('é'.repeat(128))).toThrow()
    expect(() => validateTransferInput('/home/../test', 'file', 0)).toThrow()
    expect(() => validateTransferInput('relative', 'file', 0)).toThrow()
  })
})
