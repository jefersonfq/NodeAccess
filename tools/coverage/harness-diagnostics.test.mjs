import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
const { fixtureDiagnostic, sanitizeFixtureDiagnostic, parseHarnessDiagnostic, sanitizeHarnessDiagnostic, readHarnessDiagnostic } = createRequire(import.meta.url)('./harness-diagnostics.cjs')
const scripts = ['sonar-frontend-review.cjs', 'table-review.cjs', 'terminal-experience-playwright.cjs', 'platform-settings-playwright.cjs', 'sonar-flow-coverage.cjs', 'ha-playwright-smoke.cjs', 'audit-input-safety-playwright.cjs', 'terminal-highlight-budget.mjs', 'sites-smoke.mjs', 'adoption-smoke.mjs', 'site-assistance-browser.mjs', 'site-terminal-real.mjs', 'sites-volume-smoke.cjs', 'site-assistance-dom-coverage.mjs']
test('all allowed script frames yield only class and bounded coordinates', () => {
  for (const name of scripts) {
    const result = parseHarnessDiagnostic(`AssertionError [ERR_ASSERTION]: PRIVATE selector\n    at main (/PRIVATE/${name}:123:45)\n    at /secret/other.cjs:1:1`, `tools/${name}`)
    assert.deepEqual(result, { category: 'ASSERTION', line: 123, column: 45 })
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|selector|secret|\.cjs/)
  }
  assert.deepEqual(parseHarnessDiagnostic('TimeoutError: private\n    at /private/table-review.cjs:8:2', 'table-review.cjs'), { category: 'TIMEOUT', line: 8, column: 2 })
  assert.deepEqual(parseHarnessDiagnostic('TypeError: private\n    at /private/table-review.cjs:8:2', 'table-review.cjs'), { category: 'OTHER', line: 8, column: 2 })
})
test('unexpected names, malformed frames and injected diagnostic fields cannot escape the allowlist', () => {
  for (const frame of ['    at /tmp/evil-table-review.cjs:2:3', '/tmp/table-review.cjs:2:3', '    at /tmp/table-review.cjs:0:3', '    at /tmp/table-review.cjs:9999999:3']) assert.equal(parseHarnessDiagnostic(frame, 'table-review.cjs'), undefined)
  assert.equal(parseHarnessDiagnostic('    at /tmp/secret.cjs:2:3', 'secret.cjs'), undefined)
  for (const value of [null, { category: 'SECRET', line: 1, column: 1 }, { category: 'OTHER', line: 'secret', column: 1 }, { category: 'OTHER', line: 1, column: -1 }]) assert.equal(sanitizeHarnessDiagnostic(value), undefined)
  assert.deepEqual(sanitizeHarnessDiagnostic({ category: 'OTHER', line: 1, column: 2, message: 'SECRET' }), { category: 'OTHER', line: 1, column: 2 })
})
test('bounded reader refuses symlink, directory, absent and excessive logs', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness-diagnostic-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'log'), alias = join(root, 'alias')
  assert.equal(readHarnessDiagnostic(file, scripts[0]), undefined)
  assert.equal(readHarnessDiagnostic(root, scripts[0]), undefined)
  writeFileSync(file, `Error: PRIVATE\n    at /private/${scripts[0]}:3:4`)
  symlinkSync(file, alias); assert.equal(readHarnessDiagnostic(alias, scripts[0]), undefined)
  assert.deepEqual(readHarnessDiagnostic(file, scripts[0]), { category: 'OTHER', line: 3, column: 4 })
  writeFileSync(file, 'x'.repeat(65537)); assert.equal(readHarnessDiagnostic(file, scripts[0]), undefined)
})
test('real failed child assertion stays failed while its stack is safely projected', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness-diagnostic-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, scripts[0]), log = join(root, 'private.log')
  writeFileSync(file, "require('node:assert/strict').equal('PRIVATE-A', 'PRIVATE-B')")
  const child = spawnSync(process.execPath, [file], { encoding: 'utf8', timeout: 3000 })
  assert.equal(child.status, 1)
  writeFileSync(log, child.stderr, { mode: 0o600 })
  const result = readHarnessDiagnostic(log, scripts[0])
  assert.equal(result.category, 'ASSERTION'); assert.equal(result.line, 1); assert.ok(result.column > 0)
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|tmp|assert|\.cjs/)
})

test('timeout headers preserve positive and negative cases across log lines', () => {
  const cases = [
    ['TimeoutError: PRIVATE', 'TIMEOUT'], ['xTimeoutError: PRIVATE', 'OTHER'],
    ['x\rTimeoutError: PRIVATE', 'TIMEOUT'], ['x\u2028TimeoutError: PRIVATE', 'TIMEOUT'],
    ['locator.click: Timeout 5000ms exceeded.', 'TIMEOUT'], ['locator.fill: Timeout 0ms exceeded.PRIVATE', 'TIMEOUT'],
    [': Timeout 1ms exceeded.', 'OTHER'], ['x: Timeout ms exceeded.', 'OTHER'],
    ['x: Timeout -1ms exceeded.', 'OTHER'], ['x: Timeout 1.5ms exceeded.', 'OTHER'],
    ['x: Timeout  1ms exceeded.', 'OTHER'], ['x: Timeout １ms exceeded.', 'OTHER'],
    ['x: Timeout 123xms exceeded.', 'OTHER'], ['x: Timeout 1ms exceeded', 'OTHER'],
    ['x: Timeout 1ms  exceeded.', 'OTHER'], ['x: Timeout 1ms exceeded. x: Timeout broken', 'TIMEOUT'],
    ['x: Timeout broken x: Timeout 5ms exceeded.', 'TIMEOUT'], ['x\r: Timeout 1ms exceeded.', 'TIMEOUT'],
    ['\n: Timeout 1ms exceeded.', 'OTHER'], ['x\nlocator.fill: Timeout 1ms exceeded.', 'TIMEOUT'],
  ]
  for (const [header, category] of cases) {
    const result = parseHarnessDiagnostic(`${header}\n    at main (/private/table-review.cjs:8:2)`, 'table-review.cjs')
    assert.deepEqual(result, { category, line: 8, column: 2 })
  }
  assert.deepEqual(parseHarnessDiagnostic('AssertionError: PRIVATE\nTimeoutError: PRIVATE\n    at /private/table-review.cjs:8:2', 'table-review.cjs'), { category: 'ASSERTION', line: 8, column: 2 })
})
test('long failed markers and digit runs finish within a bounded real child process', () => {
  const helper = new URL('./harness-diagnostics.cjs', import.meta.url).pathname
  const script = `const {parseHarnessDiagnostic}=require(process.argv[1]); const frame='\\n    at /private/table-review.cjs:8:2'; const texts=['\\r'.repeat(60000),'x'.repeat(1000000)+': Timeout '+'9'.repeat(1000000)+'ms wrong', 'x: Timeout wrong '.repeat(60000), 'x: Timeout wrong '.repeat(60000)+'x: Timeout 5000ms exceeded.']; process.stdout.write(JSON.stringify(texts.map(text=>parseHarnessDiagnostic(text+frame,'table-review.cjs').category)));`
  const child = spawnSync(process.execPath, ['-e', script, helper], { encoding: 'utf8', timeout: 3000 })
  assert.equal(child.error, undefined); assert.equal(child.status, 0)
  assert.deepEqual(JSON.parse(child.stdout), ['OTHER', 'OTHER', 'OTHER', 'TIMEOUT'])
})

test('real caught async errors preserve coordinates despite Node property-inspection suffix', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness-diagnostic-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, scripts[0]), log = join(root, 'private.log')
  for (const [statement, category] of [
    ["require('node:assert/strict').equal('PRIVATE-A','PRIVATE-B')", 'ASSERTION'],
    ["const error=new Error('PRIVATE');error.name='TimeoutError';throw error", 'TIMEOUT'],
    ["throw new TypeError('PRIVATE')", 'OTHER'],
  ]) {
    writeFileSync(file, `async function main(){await Promise.resolve();${statement}}\nmain().catch(error=>{console.error(error);process.exitCode=1})`)
    const child = spawnSync(process.execPath, [file], { encoding: 'utf8', timeout: 3000 })
    assert.equal(child.status, 1)
    writeFileSync(log, child.stderr, { mode: 0o600 })
    const result = readHarnessDiagnostic(log, scripts[0])
    assert.equal(result.category, category); assert.equal(result.line, 1); assert.ok(result.column > 0)
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|tmp|main|\.cjs/)
    if (category === 'ASSERTION') assert.ok(child.stderr.includes(') {\n'))
  }
})
test('only exact Node suffixes and bounded positions are accepted for every allowlisted frame', () => {
  for (const script of scripts) for (const suffix of ['', ')', ' {', ') {']) for (const ending of ['\n', '\r\n']) {
    const result = parseHarnessDiagnostic(`AssertionError: PRIVATE\n    at main (/PRIVATE/${script}:1000000:100000${suffix}${ending}PRIVATE`, script)
    assert.deepEqual(result, { category: 'ASSERTION', line: 1000000, column: 100000 })
  }
  for (const suffix of [') {PRIVATE', ') {{', ') PRIVATE', ') { ', ') {};', ')\t{']) {
    assert.equal(parseHarnessDiagnostic(`AssertionError: PRIVATE\n    at main (/PRIVATE/table-review.cjs:8:2${suffix}`, 'table-review.cjs'), undefined)
  }
  for (const [line, column] of [[0, 1], [1, 0], [1000001, 1], [1, 100001]]) {
    assert.equal(parseHarnessDiagnostic(`AssertionError: PRIVATE\n    at main (/PRIVATE/table-review.cjs:${line}:${column}) {`, 'table-review.cjs'), undefined)
  }
  assert.equal(parseHarnessDiagnostic('Error [TimeoutError]: PRIVATE\n    at /PRIVATE/not-allowed.cjs:8:2) {', 'not-allowed.cjs'), undefined)
  assert.deepEqual(parseHarnessDiagnostic('Error [NotTimeoutError]: PRIVATE\n    at /PRIVATE/table-review.cjs:8:2) {', 'table-review.cjs'), { category: 'OTHER', line: 8, column: 2 })
})

test('fixture errors expose only a fixed category, method, route and phase', () => {
  const request = { method: 'POST', url: '/api/v1/vault-security/extension/sites/fill/consume?token=PRIVATE' }
  for (const [error, category] of [
    [Object.assign(new Error('PRIVATE'), { code: 'HARNESS_ASSERTION' }), 'ASSERTION'],
    [new SyntaxError('PRIVATE'), 'INVALID_JSON'], [{ name: 'ZodError', issues: ['PRIVATE'] }, 'SCHEMA_VALIDATION'],
    [{ code: 'ECONNRESET' }, 'REQUEST_ABORTED'], [{ code: 'ABORT_ERR' }, 'REQUEST_ABORTED'],
    [{ code: 'FIXTURE_BODY_TOO_LARGE' }, 'REQUEST_TOO_LARGE'],
    [{ code: 'ERR_HTTP_HEADERS_SENT' }, 'RESPONSE_STATE'], [{ code: 'ERR_STREAM_WRITE_AFTER_END' }, 'RESPONSE_STATE'],
    [new Error('PRIVATE'), 'OTHER'], [null, 'OTHER'],
  ]) {
    assert.deepEqual(fixtureDiagnostic(error, request, 'matrix'), { category, method: 'POST', route: request.url.split('?')[0], phase: 'matrix' })
  }
  assert.deepEqual(fixtureDiagnostic({ message: 'PRIVATE', code: 'PRIVATE' }, { method: 'PRIVATE', url: '/PRIVATE?secret' }, 'PRIVATE'),
    { category: 'OTHER', method: 'UNKNOWN', route: 'UNKNOWN', phase: 'UNKNOWN' })
  assert.deepEqual(fixtureDiagnostic(undefined, undefined, undefined),
    { category: 'OTHER', method: 'UNKNOWN', route: 'UNKNOWN', phase: 'UNKNOWN' })
  for (const value of [null, undefined, 'PRIVATE', 1]) assert.equal(sanitizeFixtureDiagnostic(value), undefined)
})
test('fixture diagnostic travels with a failing sites frame and is sanitized again', () => {
  const fixture = { category: 'REQUEST_ABORTED', method: 'POST', route: '/api/v1/vault-security/extension/sites/list', phase: 'interaction' }
  const frame = '\nError: fixture-valid\n    at /PRIVATE/sites-smoke.mjs:430:3'
  const log = 'VAULT_FIXTURE_DIAGNOSTIC ' + JSON.stringify({ ...fixture, message: 'PRIVATE', body: 'PRIVATE' }) + frame
  assert.deepEqual(parseHarnessDiagnostic(log, 'sites-smoke.mjs'), { category: 'OTHER', line: 430, column: 3, fixture })
  assert.equal(parseHarnessDiagnostic(log, 'adoption-smoke.mjs'), undefined)
  assert.equal(parseHarnessDiagnostic(log.replaceAll('sites-smoke', 'adoption-smoke'), 'adoption-smoke.mjs').fixture, undefined)
  for (const malformed of ['{', 'null', '"PRIVATE"']) {
    assert.equal(parseHarnessDiagnostic('VAULT_FIXTURE_DIAGNOSTIC ' + malformed + frame, 'sites-smoke.mjs').fixture, undefined)
  }
  const unknown = parseHarnessDiagnostic('VAULT_FIXTURE_DIAGNOSTIC ' + JSON.stringify({ category: 'PRIVATE', method: 'PRIVATE', route: '/PRIVATE', phase: 'PRIVATE' }) + frame, 'sites-smoke.mjs')
  assert.deepEqual(unknown.fixture, { category: 'OTHER', method: 'UNKNOWN', route: 'UNKNOWN', phase: 'UNKNOWN' })
  assert.doesNotMatch(JSON.stringify(unknown), /PRIVATE/)
})

test('adoption final JSON error decodes stacks but exports only bounded coordinates and category', () => {
  for (const [header, category] of [
    ['AssertionError [ERR_ASSERTION]: PRIVATE', 'ASSERTION'],
    ['TimeoutError: PRIVATE', 'TIMEOUT'], ['locator.click: Timeout 30000ms exceeded.', 'TIMEOUT'],
    ['TypeError: PRIVATE', 'OTHER'],
  ]) {
    const error = header + '\n    at main (file:///PRIVATE/adoption-smoke.mjs:123:4)'
    const log = 'build output\n' + JSON.stringify({ status: 'failed', error, secret: 'PRIVATE', nested: { error: 'PRIVATE' } }, null, 2) + '\n\t'
    const result = parseHarnessDiagnostic(log, 'tools/vault-extension/adoption-smoke.mjs')
    assert.deepEqual(result, { category, line: 123, column: 4 })
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|file|secret|error|stack|status/)
  }
  const error = 'Error: PRIVATE "quoted" ação 雪\n    at /PRIVATE/adoption-smoke.mjs:8:2'
  assert.deepEqual(parseHarnessDiagnostic(JSON.stringify({ error }), 'adoption-smoke.mjs'), { category: 'OTHER', line: 8, column: 2 })
})
test('adoption JSON fallback rejects malformed roots, nested errors, wrong scripts and trailing data', () => {
  const error = 'Error: PRIVATE\n    at /PRIVATE/adoption-smoke.mjs:8:2'
  for (const value of [null, [], [{ error }], 'PRIVATE', 42, true, {}, { nested: { error } }, { error: null }, { error: 1 }, { error: { stack: error } }, { error: [error] }]) {
    assert.equal(parseHarnessDiagnostic(JSON.stringify(value), 'adoption-smoke.mjs'), undefined)
  }
  const valid = JSON.stringify({ error })
  for (const log of [valid.slice(0, -1), valid + ' garbage', valid + '\n{}', 'build only', ' ' + valid]) {
    assert.equal(parseHarnessDiagnostic(log, 'adoption-smoke.mjs'), undefined)
  }
  assert.equal(parseHarnessDiagnostic(JSON.stringify({ error: error.replace('adoption-smoke.mjs', 'sites-smoke.mjs') }), 'adoption-smoke.mjs'), undefined)
  assert.equal(parseHarnessDiagnostic(valid, 'not-allowed.mjs'), undefined)
  assert.equal(parseHarnessDiagnostic(JSON.stringify({ error: error.replace('adoption-smoke.mjs', 'sites-smoke.mjs') }), 'sites-smoke.mjs'), undefined)
  // A malformed final object must not cause a search back through earlier valid objects.
  assert.equal(parseHarnessDiagnostic(valid + '\n{broken', 'adoption-smoke.mjs'), undefined)
})
test('direct stack wins; JSON classification uses only the own error field with documented last-key semantics', () => {
  const error = 'TimeoutError: PRIVATE\n    at /PRIVATE/adoption-smoke.mjs:8:2'
  const json = JSON.stringify({ error, body: 'AssertionError: PRIVATE' })
  const direct = 'AssertionError: PRIVATE\n    at /PRIVATE/adoption-smoke.mjs:99:3\n'
  assert.deepEqual(parseHarnessDiagnostic(direct + json, 'adoption-smoke.mjs'), { category: 'ASSERTION', line: 99, column: 3 })
  assert.deepEqual(parseHarnessDiagnostic('AssertionError: unrelated build text\n' + json, 'adoption-smoke.mjs'), { category: 'TIMEOUT', line: 8, column: 2 })
  const duplicate = '{"error":42,"error":' + JSON.stringify(error) + ',"secret":"PRIVATE"}'
  assert.deepEqual(parseHarnessDiagnostic(duplicate, 'adoption-smoke.mjs'), { category: 'TIMEOUT', line: 8, column: 2 })
  assert.equal(parseHarnessDiagnostic('{"error":' + JSON.stringify(error) + ',"error":42}', 'adoption-smoke.mjs'), undefined)
})
test('adoption JSON and decoded error limits count UTF-8 bytes and keep the reader nofollow', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness-json-diagnostic-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'log'), alias = join(root, 'alias')
  const frame = '\n    at /PRIVATE/adoption-smoke.mjs:8:2'
  const prefix = 'Error: '
  const budget = 8192 - Buffer.byteLength(prefix + frame)
  const error = prefix + 'é'.repeat(Math.floor(budget / 2)) + 'x'.repeat(budget % 2) + frame
  assert.equal(Buffer.byteLength(error), 8192)
  const json = JSON.stringify({ error })
  assert.deepEqual(parseHarnessDiagnostic(json, 'adoption-smoke.mjs'), { category: 'OTHER', line: 8, column: 2 })
  assert.equal(parseHarnessDiagnostic(JSON.stringify({ error: error + 'x' }), 'adoption-smoke.mjs'), undefined)
  const atLimit = json + ' '.repeat(65536 - Buffer.byteLength(json))
  assert.equal(Buffer.byteLength(atLimit), 65536)
  writeFileSync(file, atLimit, { mode: 0o600 })
  assert.deepEqual(readHarnessDiagnostic(file, 'adoption-smoke.mjs'), { category: 'OTHER', line: 8, column: 2 })
  symlinkSync(file, alias)
  assert.equal(readHarnessDiagnostic(alias, 'adoption-smoke.mjs'), undefined)
  assert.equal(parseHarnessDiagnostic(atLimit + 'x', 'adoption-smoke.mjs'), undefined)
  writeFileSync(file, atLimit + 'x')
  assert.equal(readHarnessDiagnostic(file, 'adoption-smoke.mjs'), undefined)
})
test('many column-zero braces stay bounded and only the last complete JSON object is considered', () => {
  const json = JSON.stringify({ error: 'Error: PRIVATE\n    at /PRIVATE/adoption-smoke.mjs:8:2' })
  const prefix = '{broken\n'.repeat(7000)
  assert.ok(Buffer.byteLength(prefix + json) < 65536)
  assert.deepEqual(parseHarnessDiagnostic(prefix + json, 'adoption-smoke.mjs'), { category: 'OTHER', line: 8, column: 2 })
  assert.equal(parseHarnessDiagnostic(prefix + json + '\n{', 'adoption-smoke.mjs'), undefined)
})
test('real failed adoption-shaped child keeps exit one while its final JSON stack is projected', t => {
  const root = mkdtempSync(join(tmpdir(), 'harness-json-child-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'adoption-smoke.mjs'), log = join(root, 'private.log')
  for (const [statement, category] of [
    ["assert.equal('PRIVATE-A','PRIVATE-B')", 'ASSERTION'],
    ["const error=new Error('PRIVATE');error.name='TimeoutError';throw error", 'TIMEOUT'],
    ["throw new TypeError('PRIVATE')", 'OTHER'],
  ]) {
    writeFileSync(file, "import assert from 'node:assert/strict'\nasync function main(){await Promise.resolve();" + statement + "}\nmain().catch(error=>{console.log('build output');console.log(JSON.stringify({status:'failed',error:String(error.stack).slice(0,2000),body:'PRIVATE'},null,2));process.exitCode=1})")
    const child = spawnSync(process.execPath, [file], { encoding: 'utf8', timeout: 3000 })
    assert.equal(child.status, 1)
    writeFileSync(log, child.stdout, { mode: 0o600 })
    const result = readHarnessDiagnostic(log, 'adoption-smoke.mjs')
    assert.equal(result.category, category)
    assert.equal(result.line, 2)
    assert.ok(result.column > 0)
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|tmp|body|error|stack|status/)
  }
})

test('keyboard diagnostics accept only enums bounded counts and a boolean replacement flag', () => {
  const { sanitizeTerminalKeyboardDiagnostic } = createRequire(import.meta.url)('./harness-diagnostics.cjs')
  const input = { phase: 'collapse', focus: 'folder', target: 'folder', aria: 'expanded', nodeReplaced: false, keydown: 2, keyup: 2, click: 1, repeat: 0, prevented: 1 }
  assert.deepEqual(sanitizeTerminalKeyboardDiagnostic({ ...input, text: 'SECRET', html: '<secret>', events: ['SECRET'] }), input)
  for (const field of ['phase', 'focus', 'target', 'aria']) {
    const safe = sanitizeTerminalKeyboardDiagnostic({ ...input, [field]: 'SECRET' })
    assert.equal(safe[field], 'UNKNOWN')
    assert.doesNotMatch(JSON.stringify(safe), /SECRET/)
  }
  for (const field of ['keydown', 'keyup', 'click', 'repeat', 'prevented']) {
    for (const value of [-1, 9, 1.5, '2', null, undefined, Infinity]) assert.equal(sanitizeTerminalKeyboardDiagnostic({ ...input, [field]: value }), undefined)
    for (const value of [0, 8]) assert.equal(sanitizeTerminalKeyboardDiagnostic({ ...input, [field]: value })[field], value)
  }
  for (const value of [null, [], 'SECRET', { ...input, nodeReplaced: 'false' }]) assert.equal(sanitizeTerminalKeyboardDiagnostic(value), undefined)
})
test('keyboard marker is bounded and only the terminal script can carry it through sanitization', () => {
  const keyboard = { phase: 'collapse', focus: 'terminal', target: 'folder', aria: 'expanded', nodeReplaced: true, keydown: 2, keyup: 2, click: 1, repeat: 0, prevented: 0 }
  const frame = '\nTimeoutError: SECRET\n    at /SECRET/terminal-experience-playwright.cjs:658:14'
  const marker = 'TERMINAL_KEYBOARD_DIAGNOSTIC ' + JSON.stringify({ ...keyboard, text: 'SECRET' })
  const diagnostic = parseHarnessDiagnostic(marker + frame, 'terminal-experience-playwright.cjs')
  assert.deepEqual(diagnostic, { category: 'TIMEOUT', line: 658, column: 14, keyboard })
  assert.deepEqual(sanitizeHarnessDiagnostic(diagnostic, 'terminal-experience-playwright.cjs'), diagnostic)
  for (const script of [undefined, 'other.cjs', 'adoption-smoke.mjs']) assert.equal(sanitizeHarnessDiagnostic(diagnostic, script).keyboard, undefined)
  assert.equal(parseHarnessDiagnostic((marker + frame).replaceAll('terminal-experience-playwright.cjs', 'table-review.cjs'), 'table-review.cjs').keyboard, undefined)
  for (const payload of ['{broken', 'null', '[]', '"SECRET"', JSON.stringify({ ...keyboard, click: 9 })]) {
    assert.equal(parseHarnessDiagnostic('TERMINAL_KEYBOARD_DIAGNOSTIC ' + payload + frame, 'terminal-experience-playwright.cjs').keyboard, undefined)
  }
  assert.ok(parseHarnessDiagnostic(marker.padEnd(1024, ' ') + frame, 'terminal-experience-playwright.cjs').keyboard)
  assert.equal(parseHarnessDiagnostic(marker.padEnd(1025, ' ') + frame, 'terminal-experience-playwright.cjs').keyboard, undefined)
  assert.equal(parseHarnessDiagnostic(marker + frame + '\n' + 'x'.repeat(65536), 'terminal-experience-playwright.cjs').keyboard, undefined)
})
