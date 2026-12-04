import { performance } from 'node:perf_hooks'

const marker = 'TLS_SOAK_DIAGNOSTIC '
const stages = ['device', 'authorize', 'event']
const reasons = ['HEALTHY_REQUEST', 'FORBIDDEN', 'DRAIN', 'FAULT_CRITERIA', 'RECOVERY_CRITERIA', 'OTHER']
const phases = ['baseline', 'faults', 'recovery']
const errors = ['EOFError', 'TimeoutError', 'SSLError', 'ConnectionError', 'OSError']
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const bounded = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 3600000
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000
export function sanitizeSoakDiagnostic(value) {
  if (!object(value) || value.schemaVersion !== 1) return undefined
  const safe = { schemaVersion: 1, reason: reasons.includes(value.reason) ? value.reason : 'UNKNOWN',
    phase: phases.includes(value.phase) ? value.phase : 'UNKNOWN',
    errorType: errors.includes(value.errorType) ? value.errorType : 'UNKNOWN' }
  for (const key of ['expectedAllowed', 'actualValid', 'pythonCoverage', 'nodeCoverage']) {
    if (typeof value[key] === 'boolean') safe[key] = value[key]
  }
  for (const key of ['eventLoopMaxMs', 'eventLoopP95Ms']) if (bounded(value[key])) safe[key] = value[key]
  if (object(value.counters)) {
    safe.counters = {}
    for (const key of ['accepted', 'rejected', 'requests', 'errors', 'timeouts', 'pendingOperations']) {
      if (count(value.counters[key])) safe.counters[key] = value.counters[key]
    }
  }
  if (object(value.timings)) {
    safe.timings = {}
    for (const stage of stages) {
      const input = value.timings[stage]
      if (!object(input)) continue
      const output = {}
      for (const key of ['completed', 'active']) if (count(input[key])) output[key] = input[key]
      for (const key of ['maxMs', 'activeMaxMs']) if (bounded(input[key])) output[key] = input[key]
      safe.timings[stage] = output
    }
  }
  return safe
}
export function parseSoakDiagnostic(log) {
  if (typeof log !== 'string' || Buffer.byteLength(log) > 65536) return undefined
  const line = log.split('\n').find(value => value.startsWith(marker))
  if (!line || Buffer.byteLength(line) > 4096) return undefined
  try { return sanitizeSoakDiagnostic(JSON.parse(line.slice(marker.length))) } catch { return undefined }
}
export function createSoakDiagnostics({ now = () => performance.now(), emit = line => console.error(line) } = {}) {
  const entries = Object.fromEntries(stages.map(stage => [stage, { completed: 0, maxMs: 0, active: new Set() }]))
  let failure, emitted = false
  const measure = async (stage, action) => {
    const entry = entries[stage], start = now()
    // Runtime caps operations at 16. Keep a separate hard bound for diagnostics.
    const token = { start }
    if (entry.active.size < 64) entry.active.add(token)
    try { return await action() } finally {
      entry.active.delete(token)
      entry.completed = Math.min(1000000, entry.completed + 1)
      entry.maxMs = Math.min(3600000, Math.max(entry.maxMs, now() - start))
    }
  }
  return {
    wrap(target) {
      return new Proxy(target, { get(source, key, receiver) {
        const value = Reflect.get(source, key, receiver)
        if (!stages.includes(key) || typeof value !== 'function') return value
        return (...args) => measure(key, () => value.apply(source, args))
      } })
    },
    check(action, facts) {
      try { return action() } catch (error) { failure ??= facts; throw error }
    },
    report(facts) {
      if (emitted) return
      emitted = true
      try {
        // Cumulative across the run; authorize includes its internal audit work.
        const timings = Object.fromEntries(stages.map(stage => {
          const entry = entries[stage]
          return [stage, { completed: entry.completed, maxMs: entry.maxMs, active: entry.active.size,
            activeMaxMs: Math.min(3600000, Math.max(0, ...[...entry.active].map(token => now() - token.start))) }]
        }))
        emit(marker + JSON.stringify(sanitizeSoakDiagnostic({ schemaVersion: 1, ...(typeof facts === 'function' ? facts() : facts), ...failure, timings })))
      } catch { /* Diagnostics must never replace the original failure. */ }
    },
  }
}
