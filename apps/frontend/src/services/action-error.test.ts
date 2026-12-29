import { describe, expect, it } from 'vitest'
import { actionErrorKey } from './action-error'

describe('actionErrorKey', () => {
  it.each([[403, 'actionError.forbidden'], [404, 'actionError.gone'], [502, 'actionError.noAnswer'], [503, 'actionError.noAnswer'], [504, 'actionError.noAnswer'], [500, null], [409, null]])('explains status %s', (status, key) => {
    expect(actionErrorKey({ isAxiosError: true, response: { status } })).toBe(key)
  })
  it('tells a request without answer from an error of the page itself', () => {
    expect(actionErrorKey({ isAxiosError: true })).toBe('actionError.noAnswer')
    expect(actionErrorKey(new Error('x'))).toBeNull(); expect(actionErrorKey(undefined)).toBeNull()
  })
})
