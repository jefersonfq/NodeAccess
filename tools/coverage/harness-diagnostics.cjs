const { openSync, closeSync, fstatSync, readSync, constants } = require('node:fs')
const { basename } = require('node:path')
const scripts = new Set(['sonar-frontend-review.cjs', 'table-review.cjs', 'terminal-experience-playwright.cjs', 'platform-settings-playwright.cjs', 'sonar-flow-coverage.cjs', 'ha-playwright-smoke.cjs', 'audit-input-safety-playwright.cjs', 'terminal-highlight-budget.mjs',
  // NA-0203 vault harnesses
  'sites-smoke.mjs', 'adoption-smoke.mjs', 'site-assistance-browser.mjs', 'site-terminal-real.mjs', 'sites-volume-smoke.cjs', 'site-assistance-dom-coverage.mjs'])
const MAX_LOG_BYTES = 65536
const MAX_JSON_ERROR_BYTES = 8192
const categories = new Set(['ASSERTION', 'TIMEOUT', 'OTHER'])

const fixtureCategories = new Set(['ASSERTION', 'INVALID_JSON', 'SCHEMA_VALIDATION', 'REQUEST_ABORTED', 'REQUEST_TOO_LARGE', 'RESPONSE_STATE', 'OTHER'])
const fixtureMethods = new Set(['GET', 'POST', 'OPTIONS'])
const fixturePhases = new Set(['setup', 'interaction', 'matrix', 'terminal'])
const fixtureRoutes = new Set(['/vault/extension/connect', '/hosts', '/vaultnaccess-build.json',
  ...['/token', '/items', '/capabilities', '/sites/current-hosts', '/sites/hosts', '/sites/list', '/sites/create', '/sites/update', '/sites/fill/authorize', '/sites/fill/consume'].map(path => `/api/v1/vault-security/extension${path}`)])
function sanitizeFixtureDiagnostic(value) {
  if (!value || typeof value !== 'object') return undefined
  return { category: fixtureCategories.has(value.category) ? value.category : 'OTHER',
    method: fixtureMethods.has(value.method) ? value.method : 'UNKNOWN',
    route: fixtureRoutes.has(value.route) ? value.route : 'UNKNOWN',
    phase: fixturePhases.has(value.phase) ? value.phase : 'UNKNOWN' }
}
function fixtureDiagnostic(error, request, phase) {
  let category = 'OTHER'
  if (error?.code === 'HARNESS_ASSERTION') category = 'ASSERTION'
  else if (error instanceof SyntaxError) category = 'INVALID_JSON'
  else if (error?.name === 'ZodError') category = 'SCHEMA_VALIDATION'
  else if (['ECONNRESET', 'ABORT_ERR'].includes(error?.code)) category = 'REQUEST_ABORTED'
  else if (error?.code === 'FIXTURE_BODY_TOO_LARGE') category = 'REQUEST_TOO_LARGE'
  else if (['ERR_HTTP_HEADERS_SENT', 'ERR_STREAM_WRITE_AFTER_END'].includes(error?.code)) category = 'RESPONSE_STATE'
  return sanitizeFixtureDiagnostic({ category, method: request?.method, route: request?.url?.split('?')[0], phase })
}
function parseFixtureDiagnostic(text) {
  const line = text.split('\n').find(item => item.startsWith('VAULT_FIXTURE_DIAGNOSTIC '))
  if (!line) return undefined
  try { return sanitizeFixtureDiagnostic(JSON.parse(line.slice('VAULT_FIXTURE_DIAGNOSTIC '.length))) } catch { return undefined }
}


const keyboardPhases = new Set(['focus', 'expand', 'collapse'])
const keyboardTargets = new Set(['folder', 'terminal', 'other', 'none'])
const keyboardAria = new Set(['expanded', 'collapsed', 'missing'])
const keyboardCounts = ['keydown', 'keyup', 'click', 'repeat', 'prevented']
function sanitizeTerminalKeyboardDiagnostic(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.nodeReplaced !== 'boolean') return undefined
  if (keyboardCounts.some(key => !Number.isSafeInteger(value[key]) || value[key] < 0 || value[key] > 8)) return undefined
  const safe = { phase: keyboardPhases.has(value.phase) ? value.phase : 'UNKNOWN',
    focus: keyboardTargets.has(value.focus) ? value.focus : 'UNKNOWN',
    target: keyboardTargets.has(value.target) ? value.target : 'UNKNOWN',
    aria: keyboardAria.has(value.aria) ? value.aria : 'UNKNOWN', nodeReplaced: value.nodeReplaced }
  for (const key of keyboardCounts) safe[key] = value[key]
  return safe
}
function parseKeyboardDiagnostic(text) {
  if (Buffer.byteLength(text, 'utf8') > MAX_LOG_BYTES) return undefined
  const line = text.split('\n').find(item => item.startsWith('TERMINAL_KEYBOARD_DIAGNOSTIC '))
  if (!line || Buffer.byteLength(line, 'utf8') > 1024) return undefined
  try { return sanitizeTerminalKeyboardDiagnostic(JSON.parse(line.slice('TERMINAL_KEYBOARD_DIAGNOSTIC '.length))) } catch { return undefined }
}

function sanitizeHarnessDiagnostic(value, script) {
  if (!value || !categories.has(value.category)) return undefined
  if (!Number.isSafeInteger(value.line) || value.line < 1 || value.line > 1000000) return undefined
  if (!Number.isSafeInteger(value.column) || value.column < 1 || value.column > 100000) return undefined
  const keyboard = script === 'terminal-experience-playwright.cjs' ? sanitizeTerminalKeyboardDiagnostic(value.keyboard) : undefined
  const fixture = sanitizeFixtureDiagnostic(value.fixture)
  return { category: value.category, line: value.line, column: value.column, ...(fixture ? { fixture } : {}), ...(keyboard ? { keyboard } : {}) }
}
function locatorTimeout(line) {
  const marker = ': Timeout '
  let offset = line.indexOf(marker)
  while (offset !== -1) {
    const start = offset + marker.length
    let end = start
    while (end < line.length && line[end] >= '0' && line[end] <= '9') end++
    if (offset > 0 && end > start && line.startsWith('ms exceeded.', end)) return true
    offset = line.indexOf(marker, start)
  }
  return false
}
function timeoutMessage(text) {
  if (text.split(/[\n\r\u2028\u2029]/u).some(line => line.startsWith('TimeoutError:') || line.startsWith('Error [TimeoutError]:'))) return true
  return text.split('\n').some(line => locatorTimeout(line))
}
function stackDiagnostic(text, name) {
  const pattern = new RegExp(`^ {4}at [^\\n]*[\\\\/]${name.replaceAll('.', '\\.')}:(\\d{1,7}):(\\d{1,6})\\)?(?: \\{)?\\r?$`, 'm')
  const frame = pattern.exec(text)
  if (!frame) return undefined
  let category = 'OTHER'
  if (/^AssertionError(?: \[ERR_ASSERTION\])?:/m.test(text)) category = 'ASSERTION'
  else if (timeoutMessage(text)) category = 'TIMEOUT'
  return sanitizeHarnessDiagnostic({ category, line: Number(frame[1]), column: Number(frame[2]), fixture: name === 'sites-smoke.mjs' ? parseFixtureDiagnostic(text) : undefined, keyboard: name === 'terminal-experience-playwright.cjs' ? parseKeyboardDiagnostic(text) : undefined }, name)
}
// Adoption prints a final pretty JSON result instead of a direct stderr stack.
// Parse only its last column-zero object, once; never search nested error fields.
// JSON.parse uses the last duplicate key; only the bounded own error string is read.
function finalJsonError(text) {
  if (Buffer.byteLength(text, 'utf8') > MAX_LOG_BYTES) return undefined
  const boundary = text.lastIndexOf('\n{')
  let start = text.startsWith('{') ? 0 : -1
  if (boundary >= 0) start = boundary + 1
  if (start < 0) return undefined
  let result
  try { result = JSON.parse(text.slice(start)) } catch { return undefined }
  if (!result || Array.isArray(result) || typeof result !== 'object' || !Object.hasOwn(result, 'error')
    || typeof result.error !== 'string' || Buffer.byteLength(result.error, 'utf8') > MAX_JSON_ERROR_BYTES) return undefined
  return result.error
}
function parseHarnessDiagnostic(text, script) {
  const name = basename(script)
  if (!scripts.has(name) || typeof text !== 'string') return undefined
  const direct = stackDiagnostic(text, name)
  if (direct || name !== 'adoption-smoke.mjs') return direct
  const stack = finalJsonError(text)
  return stack === undefined ? undefined : stackDiagnostic(stack, name)
}
function readHarnessDiagnostic(file, script) {
  let fd
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size > MAX_LOG_BYTES) return undefined
    const buffer = Buffer.alloc(MAX_LOG_BYTES + 1)
    const size = readSync(fd, buffer, 0, buffer.length, 0)
    if (size > MAX_LOG_BYTES) return undefined
    return parseHarnessDiagnostic(buffer.toString('utf8', 0, size), script)
  } catch { return undefined }
  finally { if (fd !== undefined) closeSync(fd) }
}
module.exports = { sanitizeTerminalKeyboardDiagnostic, sanitizeFixtureDiagnostic, fixtureDiagnostic, sanitizeHarnessDiagnostic, parseHarnessDiagnostic, readHarnessDiagnostic }
