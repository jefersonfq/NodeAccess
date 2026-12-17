// Diagnostic projections deliberately exclude URLs, messages and response bodies.
function safeRoute(value) {
  try { return new URL(value).pathname === '/vault' ? '/vault' : 'other' } catch { return 'unavailable' }
}
function moduleCategory(value) {
  try {
    const path = new URL(value).pathname
    if (path.startsWith('/api/v1/')) return 'api'
    if (path.startsWith('/node_modules/.vite/')) return 'optimized-dependency'
    if (path.startsWith('/src/')) return 'source-module'
    if (path === '/@vite/client') return 'vite-client'
  } catch {}
  return null
}
function safeReadiness(value) {
  return {
    readyState: ['loading', 'interactive', 'complete'].includes(value?.readyState) ? value.readyState : 'unavailable',
    appMounted: value?.appMounted === true,
    panelPresent: value?.panelPresent === true,
    panelVisible: value?.panelVisible === true,
  }
}
function moduleResponse(url, status) {
  const category = moduleCategory(url)
  return category && Number.isInteger(status) && status >= 100 && status <= 599 ? { category, status } : null
}
function pageErrorCategory(error) {
  return ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'Error'].includes(error?.name) ? error.name : 'other'
}
module.exports = { safeRoute, safeReadiness, moduleResponse, pageErrorCategory }
