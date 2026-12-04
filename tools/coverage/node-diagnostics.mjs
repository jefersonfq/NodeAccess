import { openSync, closeSync, fstatSync, readSync, constants } from 'node:fs'
import { resolve, relative, isAbsolute, join } from 'node:path'
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
const integer = (value, max = 1000000) => Number.isSafeInteger(value) && value >= 0 && value <= max
const categories = ['TEST_CODE_FAILURE', 'TIMEOUT', 'CANCELLED', 'SUBTESTS_FAILED', 'HOOK_FAILED', 'UNKNOWN']
const counts = ['tests', 'passed', 'failed', 'cancelled', 'skipped', 'todo', 'suites']
const reads = ['parsed', 'missing', 'invalid', 'not_regular', 'too_large', 'run_mismatch']
function readJson(file, limit) {
  let fd
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    if (!stat.isFile()) return { reportRead: 'not_regular' }
    if (stat.size > limit) return { reportRead: 'too_large' }
    const bytes = Buffer.alloc(limit + 1)
    let size = 0, count
    do { count = readSync(fd, bytes, size, bytes.length - size, null); size += count } while (count && size < bytes.length)
    if (size > limit) return { reportRead: 'too_large' }
    return { reportRead: 'parsed', value: JSON.parse(bytes.subarray(0, size).toString('utf8')) }
  } catch (error) {
    return { reportRead: error.code === 'ENOENT' ? 'missing' : error.code === 'ELOOP' ? 'not_regular' : 'invalid' }
  } finally { if (fd !== undefined) closeSync(fd) }
}
export function nodeDiagnosticInput(root) {
  const { value } = readJson(join(root, 'coverage/node-test-input.json'), 262144)
  if (!object(value) || !uuid(value.runId) || !Array.isArray(value.files) || value.files.length > 2048) return undefined
  if (!value.files.every(file => typeof file === 'string' && file.length <= 512
    && /^(apps\/agent\/src|scripts|tools)\/[A-Za-z0-9_./-]+\.(test|spec)\.(js|mjs|cjs)$/.test(file)
    && !file.split('/').includes('..'))) return undefined
  return { runId: value.runId, files: value.files }
}
function sourceFile(root, value, allowed) {
  if (typeof value !== 'string' || value.length > 4096) return undefined
  const file = isAbsolute(value) ? relative(resolve(root), value) : value
  return allowed.has(file) ? file : undefined
}
export function sanitizeNodeDiagnostic(value, files) {
  const safe = { complete: false, truncated: false, failures: [] }
  if (!object(value)) return { ...safe, reportRead: 'invalid' }
  safe.reportRead = reads.includes(value.reportRead) ? value.reportRead : 'invalid'
  safe.complete = value.complete === true
  safe.truncated = value.truncated === true
  for (const key of counts) if (integer(value[key])) safe[key] = value[key]
  if (!counts.every(key => integer(value[key]))) safe.complete = false
  if (!Array.isArray(value.failures)) { safe.complete = false; return safe }
  const allowed = new Set(files)
  safe.truncated ||= value.failures.length > 16
  for (const entry of value.failures.slice(0, 16)) {
    if (!object(entry)) { safe.truncated = true; continue }
    const failure = { category: categories.includes(entry.category) ? entry.category : 'UNKNOWN' }
    if (allowed.has(entry.file)) failure.file = entry.file
    for (const key of ['line', 'column']) if (integer(entry[key]) && entry[key] > 0) failure[key] = entry[key]
    safe.failures.push(failure)
  }
  return safe
}
export function readNodeDiagnostic(root, runId, files) {
  const input = readJson(join(root, 'coverage/node-tests.json'), 16384)
  if (input.reportRead !== 'parsed') return sanitizeNodeDiagnostic(input, files)
  if (!uuid(runId) || input.value?.runId !== runId) return sanitizeNodeDiagnostic({ reportRead: 'run_mismatch' }, files)
  return sanitizeNodeDiagnostic({ ...input.value, reportRead: 'parsed' }, files)
}
export async function collectNodeDiagnostic(events, { root, runId, files }) {
  const safe = { runId, reportRead: 'parsed', complete: false, truncated: false, failures: [] }
  const allowed = new Set(files)
  for await (const event of events) {
    if (!object(event) || !object(event.data)) continue
    const data = event.data
    if (event.type === 'test:summary' && data.file === undefined) {
      if (object(data.counts) && counts.every(key => Number.isSafeInteger(data.counts[key]) && data.counts[key] >= 0)) {
        for (const key of counts) safe[key] = Math.min(1000000, data.counts[key])
        safe.truncated ||= counts.some(key => data.counts[key] > 1000000)
        safe.complete = true
      }
    }
    if (event.type !== 'test:fail') continue
    if (safe.failures.length === 16) { safe.truncated = true; continue }
    const type = data.details?.error?.failureType
    const category = ({ testCodeFailure: 'TEST_CODE_FAILURE', testTimeoutFailure: 'TIMEOUT',
      cancelledByParent: 'CANCELLED', subtestsFailed: 'SUBTESTS_FAILED', hookFailed: 'HOOK_FAILED' })[type] ?? 'UNKNOWN'
    const failure = { category }
    const file = sourceFile(root, data.file, allowed)
    if (file) failure.file = file
    for (const key of ['line', 'column']) if (integer(data[key]) && data[key] > 0) failure[key] = data[key]
    safe.failures.push(failure)
  }
  return { ...sanitizeNodeDiagnostic(safe, files), runId }
}
