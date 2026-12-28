import { describe, expect, it } from 'vitest'
import { homeHeadline, homeSteps } from './home-story'

const input = { hostTotal: 0, sessions: 0, favorites: 0, canCreateHosts: true }
describe('Home guidance (NA-0234)', () => {
  it('shows the first steps until all are done, and nothing while unknown', () => {
    expect(homeSteps(input).map((step) => [step.key, step.done])).toEqual([['host', false], ['connect', false], ['favorite', false]])
    expect(homeSteps({ ...input, canCreateHosts: false })[0].key).toBe('askHost')
    expect(homeSteps({ ...input, hostTotal: 2, sessions: 1 }).filter((step) => !step.done).map((step) => step.key)).toEqual(['favorite'])
    expect(homeSteps({ ...input, hostTotal: 2, sessions: 1, favorites: 1 })).toEqual([])
    expect(homeSteps({ ...input, hostTotal: null })).toEqual([])
  })
  it('puts open sessions first, then recent hosts', () => {
    expect([homeHeadline(1, 3), homeHeadline(0, 3), homeHeadline(0, 0)]).toEqual(['open', 'resume', 'start'])
  })
})
