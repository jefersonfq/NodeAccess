const test = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const observe = require('./terminal-keyboard-diagnostics.cjs')
let browser
test.before(async () => { browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}) })
test.after(async () => { await browser?.close() })
async function fixture(t) {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent('<button data-terminal-corporate-folder="810" aria-expanded="false">Synthetic folder</button><input aria-label="Other"><div class="xterm"><textarea></textarea></div>')
  await page.locator('button').evaluate(button => button.addEventListener('click', () => button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'))))
  return page
}
async function failure(page, action) {
  const original = new Error('ORIGINAL_PRIVATE')
  const messages = [], previous = console.error
  console.error = value => messages.push(value)
  try { await assert.rejects(observe(page, async mark => { await action(mark); throw original }), error => error === original) }
  finally { console.error = previous }
  assert.equal(messages.length, 1)
  assert.ok(messages[0].startsWith('TERMINAL_KEYBOARD_DIAGNOSTIC '))
  assert.doesNotMatch(messages[0], /ORIGINAL_PRIVATE|Synthetic|<button|events|stack/)
  assert.equal(await page.evaluate(() => '__nodeaccessFolderKeyboardDiagnostic' in window), false)
  return JSON.parse(messages[0].slice('TERMINAL_KEYBOARD_DIAGNOSTIC '.length))
}
test('real Enter/Space success emits no diagnostic and removes observation state', async t => {
  const page = await fixture(t), messages = [], previous = console.error
  console.error = value => messages.push(value)
  try {
    await observe(page, async mark => {
      mark('focus'); await page.locator('button').focus()
      mark('expand'); await page.keyboard.press('Enter')
      assert.equal(await page.locator('button').getAttribute('aria-expanded'), 'true')
      mark('collapse'); await page.keyboard.press('Space')
      assert.equal(await page.locator('button').getAttribute('aria-expanded'), 'false')
    })
  } finally { console.error = previous }
  assert.deepEqual(messages, [])
  assert.equal(await page.evaluate(() => '__nodeaccessFolderKeyboardDiagnostic' in window), false)
})
test('prevented second Enter reports real native key/click counts and retains original error', async t => {
  const page = await fixture(t)
  await page.evaluate(() => {
    let keys = 0
    window.addEventListener('keydown', event => { if (event.key === 'Enter' && ++keys === 2) event.preventDefault() }, true)
  })
  const diagnostic = await failure(page, async mark => {
    mark('focus'); await page.locator('button').focus()
    mark('expand'); await page.keyboard.press('Enter')
    mark('collapse'); await page.keyboard.press('Enter')
  })
  assert.deepEqual(diagnostic, { phase:'collapse',focus:'folder',target:'folder',aria:'expanded',nodeReplaced:false,keydown:2,keyup:2,click:1,repeat:0,prevented:1 })
})
test('focus target and replacement are enums and references rather than page content', async t => {
  const page = await fixture(t)
  const diagnostic = await failure(page, async mark => {
    mark('collapse')
    await page.locator('button').evaluate(button => button.replaceWith(button.cloneNode(true)))
    await page.locator('textarea').focus()
    await page.keyboard.press('Enter')
  })
  assert.equal(diagnostic.focus, 'terminal')
  assert.equal(diagnostic.target, 'terminal')
  assert.equal(diagnostic.nodeReplaced, true)
  assert.equal(diagnostic.click, 0)
})
test('real repeated keys saturate counts at eight without publishing event arrays', async t => {
  const page = await fixture(t)
  const diagnostic = await failure(page, async mark => {
    mark('expand'); await page.locator('button').focus()
    for(let i=0;i<12;i++) await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
  })
  assert.equal(diagnostic.keydown, 8)
  assert.equal(diagnostic.repeat, 8)
  assert.equal(diagnostic.click, 8)
  assert.equal(diagnostic.keyup, 1)
})
test('readout failure still attempts listener cleanup and rethrows the identical error', async () => {
  let evaluations = 0
  const original = new Error('ORIGINAL')
  const page = { evaluate: async () => { evaluations++; if(evaluations === 2) throw new Error('DIAGNOSTIC') } }
  await assert.rejects(observe(page, async mark => { mark('collapse'); throw original }), error => error === original)
  assert.equal(evaluations, 3)
})

test('in-process observer ignores unrelated keys and removes listeners even when readout fails', async () => {
  // Native EventTarget exercises the observer contract in Node; Chromium tests above
  // remain authoritative for browser focus and native Enter/Space activation.
  const saved = Object.fromEntries(['window','document','Element'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis,key)]))
  class TestElement {
    constructor(kind) { this.kind=kind; this.expanded='false' }
    closest(selector) { return (selector.includes('810') && this.kind==='folder') || (selector==='.xterm' && this.kind==='terminal') ? this : null }
    getAttribute() { return this.expanded }
  }
  const folder = new TestElement('folder'), other = new TestElement('other')
  let current=folder
  const document = new EventTarget()
  document.querySelector=()=>current
  document.activeElement=null
  const window={}
  Object.assign(globalThis,{window,document,Element:TestElement})
  const emit=(type,key,target=other,repeat=false,prevented=false)=>{
    const event=new Event(type,{cancelable:true})
    Object.defineProperties(event,{key:{value:key},target:{value:target},repeat:{value:repeat}})
    if(prevented)event.preventDefault()
    document.dispatchEvent(event)
  }
  const page={evaluate:async(fn,arg)=>fn(arg)}
  const original=new Error('ORIGINAL'), previous=console.error, logs=[]
  console.error=value=>logs.push(value)
  let read
  try {
    await assert.rejects(observe(page,async mark=>{
      mark('focus')
      read=window.__nodeaccessFolderKeyboardDiagnostic.read
      emit('keydown','Tab'); emit('keyup','Tab'); emit('click',undefined)
      assert.equal(read('focus').keydown,0)
      emit('keydown','Enter',other,true,true)
      emit('keyup','Enter',folder)
      emit('click',undefined,folder)
      folder.expanded='not-a-state'
      assert.equal(read('focus').aria,'UNKNOWN')
      assert.equal(read('focus').target,'other')
      current=null
      throw original
    }), error=>error===original)
    const diagnostic=JSON.parse(logs[0].slice('TERMINAL_KEYBOARD_DIAGNOSTIC '.length))
    assert.deepEqual(diagnostic,{phase:'focus',focus:'none',target:'other',aria:'missing',nodeReplaced:true,keydown:1,keyup:1,click:1,repeat:1,prevented:1})
    const after=read('focus')
    emit('keydown','Enter',folder);emit('click',undefined,folder)
    assert.deepEqual(read('focus'),after,'Removed listeners must not observe later events')
    current=folder
    await assert.rejects(observe(page,async()=>{
      read=window.__nodeaccessFolderKeyboardDiagnostic.read
      window.__nodeaccessFolderKeyboardDiagnostic.read=()=>{throw new Error('READ_FAILED')}
      throw original
    }),error=>error===original)
    const afterFailure=read('focus')
    emit('keydown','Enter',folder)
    assert.deepEqual(read('focus'),afterFailure)
    assert.equal(window.__nodeaccessFolderKeyboardDiagnostic,undefined)
    assert.equal(logs.length,1)
  } finally {
    console.error=previous
    for(const key of Object.keys(saved)) { if(saved[key])Object.defineProperty(globalThis,key,saved[key]);else delete globalThis[key] }
  }
})
