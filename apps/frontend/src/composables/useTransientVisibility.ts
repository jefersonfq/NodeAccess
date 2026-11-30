import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * NA-0210: becomes visible whenever `active` turns true and hides itself after `visibleMs`,
 * so a hint does not stay over content. Callers keep the text for assistive technology.
 */
export function useTransientVisibility(active: () => boolean, visibleMs: number): Ref<boolean> {
  const visible = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  const clear = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  watch(active, (isActive) => {
    clear()
    visible.value = isActive
    if (!isActive) return
    timer = setTimeout(() => {
      visible.value = false
      timer = null
    }, visibleMs)
  }, { immediate: true })
  onBeforeUnmount(clear)
  return visible
}
