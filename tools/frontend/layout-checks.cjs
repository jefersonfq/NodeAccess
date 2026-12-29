// NA-0234: where things are on the page. Runs inside the browser and returns readable problems; no fixture knowledge here.

/** Serialized into the page: keep it self-contained. */
function inspectLayout() {
  const TOLERANCE = 1
  const problems = []
  const name = (element) => {
    const text = (element.getAttribute('aria-label') || element.getAttribute('title') || element.innerText || element.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 50)
    const classes = typeof element.className === 'string' ? element.className.split(' ').filter(Boolean).slice(0, 2).join('.') : ''
    return `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''}${text ? ` "${text}"` : ''}`
  }
  const visible = (element) => {
    const box = element.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) return false
    return element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  const ancestors = (element) => {
    const list = []
    for (let parent = element.parentElement; parent; parent = parent.parentElement) list.push(parent)
    return list
  }
  const scrollsSideways = (element) => ['auto', 'scroll'].includes(getComputedStyle(element).overflowX) && element.scrollWidth > element.clientWidth + TOLERANCE
  // A wide table may scroll inside its own box. The page, and the panel that holds the page, may not.
  const isOwnScroller = (element) => scrollsSideways(element) && !element.querySelector('h1')
  // A few older screens have no title of their own.
  const main = document.querySelector('h1') ?? document.querySelector('.n-layout-content .n-layout-scroll-container > *')

  for (const element of [document.documentElement, ...(main ? ancestors(main) : [])]) {
    const hidden = element.scrollWidth - element.clientWidth
    if (hidden > TOLERANCE && element.clientWidth > 0) problems.push(`rolagem lateral de ${hidden}px em ${name(element).slice(0, 70)}`)
  }

  const controls = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=tab], [role=combobox]')].filter(visible)
  for (const control of controls) {
    if (ancestors(control).some(isOwnScroller)) continue
    const box = control.getBoundingClientRect()
    if (box.left < -TOLERANCE || box.right > innerWidth + TOLERANCE) problems.push(`fora da tela: ${name(control)} (${Math.round(box.left)} a ${Math.round(box.right)})`)
    const clip = ancestors(control).find((parent) => ['hidden', 'clip'].includes(getComputedStyle(parent).overflowX) && (box.right > parent.getBoundingClientRect().right + TOLERANCE || box.left < parent.getBoundingClientRect().left - TOLERANCE))
    if (clip) problems.push(`cortado: ${name(control)} por ${name(clip).slice(0, 60)}`)
  }

  // The padding of a clickable card is room reserved for its menu, not content.
  // What is scrolled out of its panel is not on the screen: only the part people see counts.
  const seen = (element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect()
    const box = { left, right, top, bottom }
    for (const parent of ancestors(element)) {
      if (getComputedStyle(parent).overflowY === 'visible') continue
      const limit = parent.getBoundingClientRect()
      box.top = Math.max(box.top, limit.top)
      box.bottom = Math.min(box.bottom, limit.bottom)
    }
    return box
  }
  const content = (element) => {
    const box = seen(element)
    if (element.tagName !== 'DIV') return box
    const style = getComputedStyle(element)
    return { left: box.left + Number.parseFloat(style.paddingLeft), right: box.right - Number.parseFloat(style.paddingRight), top: box.top + Number.parseFloat(style.paddingTop), bottom: box.bottom - Number.parseFloat(style.paddingBottom) }
  }
  const boxes = new Map(controls.map((control) => [control, content(control)]))
  const related = (a, b) => a.contains(b) || b.contains(a) || (a.closest('label, .n-input, .n-base-selection') && a.closest('label, .n-input, .n-base-selection') === b.closest('label, .n-input, .n-base-selection'))
  for (let first = 0; first < controls.length; first++) {
    for (let second = first + 1; second < controls.length; second++) {
      const [a, b] = [controls[first], controls[second]]
      const [one, two] = [boxes.get(a), boxes.get(b)]
      const width = Math.min(one.right, two.right) - Math.max(one.left, two.left)
      const height = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top)
      if (width > 2 && height > 2 && !related(a, b)) problems.push(`sobrepostos: ${name(a)} e ${name(b)}`)
    }
  }

  for (const button of document.querySelectorAll('.n-button__content, .na-page-header h1, .na-page-header p')) {
    if (!visible(button) || !button.innerText?.trim()) continue
    const owner = button.closest('button, a') || button
    if (owner.scrollWidth > owner.clientWidth + 2) problems.push(`texto cortado: ${name(owner)}`)
  }

  const header = document.querySelector('.na-page-header')
  const place = main && { left: Math.round(main.getBoundingClientRect().left), top: Math.round(main.getBoundingClientRect().top) }
  let frame = null
  if (header) {
    const panel = ancestors(header).find((parent) => ['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) || document.documentElement
    const [inner, outer] = [header.getBoundingClientRect(), panel.getBoundingClientRect()]
    frame = { left: Math.round(inner.left - outer.left), right: Math.round(outer.left + panel.clientWidth - inner.right) }
    const text = header.querySelector('.na-page-header__text').getBoundingClientRect()
    const actions = header.querySelector('.na-page-header__actions')?.getBoundingClientRect()
    if (actions && innerWidth >= 1024 && Math.abs(actions.right - inner.right) > 2) problems.push('ações do cabeçalho não encostam na margem direita')
    if (actions && innerWidth >= 1024 && actions.top >= text.bottom) problems.push('ações do cabeçalho caíram para a linha de baixo')
  }
  return { problems: [...new Set(problems)], place, frame }
}

module.exports = { inspectLayout }
