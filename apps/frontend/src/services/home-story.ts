export interface HomeStepInput {
  /** Hosts this person can see. Null while unknown: the first step is not shown as pending by mistake. */
  hostTotal: number | null
  sessions: number
  favorites: number
  canCreateHosts: boolean
}
export interface HomeStep { key: 'host' | 'askHost' | 'connect' | 'favorite'; done: boolean }

/** The three first steps in NodeAccess. Empty when all are done, or while the data is unknown. */
export function homeSteps(input: HomeStepInput): HomeStep[] {
  if (input.hostTotal === null) return []
  const steps: HomeStep[] = [
    { key: input.canCreateHosts ? 'host' : 'askHost', done: input.hostTotal > 0 },
    { key: 'connect', done: input.sessions > 0 },
    { key: 'favorite', done: input.favorites > 0 },
  ]
  return steps.every((step) => step.done) ? [] : steps
}

export type HomeHeadline = 'open' | 'resume' | 'start'

/** One sentence at the top: what matters now for this person. */
export function homeHeadline(openSessions: number, recentHosts: number): HomeHeadline {
  if (openSessions > 0) return 'open'
  return recentHosts > 0 ? 'resume' : 'start'
}
