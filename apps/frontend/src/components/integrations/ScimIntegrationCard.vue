<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NAlert, NButton, NDivider, NSpin, NSwitch, NTag, NText, useDialog, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import CollapsibleSection from '@/components/CollapsibleSection.vue'
import IntegrationPanel from './IntegrationPanel.vue'
import { scimService, type ScimConfigPublic } from '@/services/scim.service'

const { t } = useI18n()
const dialog = useDialog()
const message = useMessage()
const loading = ref(true)
const saving = ref(false)
const rotating = ref(false)
const loadError = ref(false)
const config = ref<ScimConfigPublic | null>(null)
const newToken = ref<string | null>(null)
const baseUrl = computed(() => `${window.location.origin}/api/v1/scim/v2`)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = false
  try { config.value = (await scimService.getConfig()).data } catch { loadError.value = true } finally { loading.value = false }
}

async function toggle(enabled: boolean): Promise<void> {
  if (!config.value) return
  saving.value = true
  try {
    config.value = (await scimService.setEnabled(enabled)).data
    message.success(t('admin.integrations.scim.saved'))
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    message.error(apiError.response?.data?.message ?? t('admin.integrations.scim.saveError'))
  } finally { saving.value = false }
}

function confirmRotate(): void {
  dialog.warning({
    title: t('admin.integrations.scim.rotateTitle'),
    content: t('admin.integrations.scim.rotateWarning'),
    positiveText: t('admin.integrations.scim.rotate'), negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      rotating.value = true
      try {
        const { data } = await scimService.rotateToken()
        newToken.value = data.token
        config.value = { enabled: false, tokenConfigured: true, tokenPrefix: data.tokenPrefix, rotatedAt: data.rotatedAt }
        message.success(t('admin.integrations.scim.rotated'))
      } catch { message.error(t('admin.integrations.scim.rotateError')); return false } finally { rotating.value = false }
    },
  })
}

onMounted(load)
</script>

<template>
  <IntegrationPanel
    panel-id="scim"
    name="SCIM 2.0"
  >
    <template #header>
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-4 min-w-0">
          <div
            class="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-xs font-semibold"
            style="background:#173a33;color:#a7f3d0;"
            aria-hidden="true"
          >
            SCIM
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-white">SCIM 2.0</span>
              <NTag
                :type="config?.enabled ? 'success' : 'default'"
                size="small"
              >
                {{ config?.enabled ? $t('admin.integrations.scim.active') : $t('admin.integrations.scim.inactive') }}
              </NTag>
            </div>
            <NText
              depth="3"
              class="text-xs"
            >
              {{ $t('admin.integrations.scim.description') }}
            </NText>
          </div>
        </div>
        <NSwitch
          :value="config?.enabled ?? false"
          :disabled="!config?.tokenConfigured || loading"
          :loading="saving"
          :aria-label="$t('admin.integrations.scim.enable')"
          @update:value="toggle"
        />
      </div>
    </template>
    <NDivider style="margin: 16px 0;" />
    <CollapsibleSection
      :title="$t('admin.integrations.scim.configuration')"
      body-class="mt-2 !bg-transparent"
    >
      <NSpin :show="loading">
        <NAlert
          v-if="loadError"
          type="error"
          :title="$t('admin.integrations.scim.loadError')"
        >
          <NButton
            size="small"
            class="mt-2"
            @click="load"
          >
            {{ $t('admin.integrations.scim.retry') }}
          </NButton>
        </NAlert>
        <div
          v-else
          class="space-y-3"
        >
          <div>
            <div class="text-xs font-medium text-gray-300">
              {{ $t('admin.integrations.scim.endpoint') }}
            </div>
            <code class="block break-all">{{ baseUrl }}</code>
          </div>
          <NAlert
            type="info"
            :show-icon="false"
          >
            {{ $t('admin.integrations.scim.tokenHelp') }}
          </NAlert>
          <NAlert
            v-if="newToken"
            type="warning"
            :title="$t('admin.integrations.scim.copyNow')"
          >
            <code class="block break-all">{{ newToken }}</code>
          </NAlert>
          <div
            v-else-if="config?.tokenConfigured"
            class="text-xs text-gray-400"
          >
            {{ $t('admin.integrations.scim.tokenConfigured', { prefix: config.tokenPrefix }) }}
          </div>
          <div class="flex justify-end">
            <NButton
              :loading="rotating"
              @click="confirmRotate"
            >
              {{ $t('admin.integrations.scim.rotate') }}
            </NButton>
          </div>
        </div>
      </NSpin>
    </CollapsibleSection>
  </IntegrationPanel>
</template>
