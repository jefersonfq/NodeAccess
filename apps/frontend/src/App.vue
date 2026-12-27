<script setup lang="ts">
import { computed, onMounted, onUnmounted, watchEffect } from 'vue'
import { NConfigProvider, NMessageProvider, NDialogProvider, darkTheme, ptBR, datePtBR } from 'naive-ui'
import { useUiStore } from '@/stores/ui'
import { initHostsCacheWarmup } from '@/services/hosts-cache-warmup.service'
import { initUserPreferencesSync } from '@/services/user-preferences.service'
import { initTerminalPopoutCoordinator } from '@/services/terminal-popout-coordinator.service'
import router from '@/router'
import { applyCssVariables } from '@/theme/design-tokens'
import { naiveThemeOverrides } from '@/theme/naive-theme'

const ui = useUiStore()
const themeOverrides = computed(() => naiveThemeOverrides(ui.themeMode))

onMounted(() => {
  initUserPreferencesSync()
  initHostsCacheWarmup()
  initTerminalPopoutCoordinator(router)
})

const stopThemeEffect = watchEffect(() => {
  document.body.dataset.theme = ui.themeMode
  applyCssVariables(document.body.style, ui.themeMode)
})

onUnmounted(() => {
  stopThemeEffect()
  delete document.body.dataset.theme
})
</script>

<template>
  <NConfigProvider
    :theme="ui.isDark ? darkTheme : null"
    :theme-overrides="themeOverrides"
    :locale="ptBR"
    :date-locale="datePtBR"
  >
    <NMessageProvider>
      <NDialogProvider>
        <RouterView />
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
