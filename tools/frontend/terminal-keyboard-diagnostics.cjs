const { sanitizeTerminalKeyboardDiagnostic } = require('../coverage/harness-diagnostics.cjs')

// Observe only this keyboard assertion block. No page text, HTML or raw events leave the page.
module.exports = async function withTerminalKeyboardDiagnostics(page, action) {
  let phase = 'focus'
  try {
    await page.evaluate(() => {
      const selector = '[data-terminal-corporate-folder="810"]'
      const initial = document.querySelector(selector)
      const state = { target: 'none', keydown: 0, keyup: 0, click: 0, repeat: 0, prevented: 0 }
      const increment = key => { state[key] = Math.min(8, state[key] + 1) }
      const classify = element => {
        if (!element) return 'none'
        if (element instanceof Element && element.closest(selector)) return 'folder'
        if (element instanceof Element && element.closest('.xterm')) return 'terminal'
        return 'other'
      }
      const keyboard = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        increment(event.type)
        if (event.type !== 'keydown') return
        state.target = classify(event.target)
        if (event.repeat) increment('repeat')
        // Capture-phase observation only, not the final value after bubbling.
        if (event.defaultPrevented) increment('prevented')
      }
      const click = event => { if (classify(event.target) === 'folder') increment('click') }
      document.addEventListener('keydown', keyboard, { capture: true })
      document.addEventListener('keyup', keyboard, { capture: true })
      document.addEventListener('click', click, { capture: true })
      window.__nodeaccessFolderKeyboardDiagnostic = {
        read: phase => {
          const current = document.querySelector(selector)
          const value = current?.getAttribute('aria-expanded')
          const aria = current ? ({ true: 'expanded', false: 'collapsed' }[value] || 'UNKNOWN') : 'missing'
          return { phase, ...state, focus: classify(document.activeElement), aria, nodeReplaced: initial !== current }
        },
        stop: () => {
          document.removeEventListener('keydown', keyboard, { capture: true })
          document.removeEventListener('keyup', keyboard, { capture: true })
          document.removeEventListener('click', click, { capture: true })
        },
      }
    })
    await action(value => { phase = value })
  } catch (error) {
    try {
      const state = await page.evaluate(phase => window.__nodeaccessFolderKeyboardDiagnostic?.read(phase), phase)
      const safe = sanitizeTerminalKeyboardDiagnostic(state)
      if (safe) console.error('TERMINAL_KEYBOARD_DIAGNOSTIC ' + JSON.stringify(safe))
    } catch { /* Diagnostic failure must never replace the original test failure. */ }
    throw error
  } finally {
    await page.evaluate(() => {
      window.__nodeaccessFolderKeyboardDiagnostic?.stop()
      delete window.__nodeaccessFolderKeyboardDiagnostic
    }).catch(() => {})
  }
}
