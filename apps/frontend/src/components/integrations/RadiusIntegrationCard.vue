<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NFormItem, NInput, NInputNumber, NModal, NSpin, NSwitch, NTag, useMessage } from 'naive-ui'
import { radiusIntegrationService, type RadiusConfigPublic, type RadiusTestResult, type RadiusHistoryEntry } from '@/services/radius-integration.service'
const { t, locale } = useI18n()
const message = useMessage()
const key = (name: string): string => t('admin.integrations.radius.' + name)
const saved = ref<RadiusConfigPublic | null>(null)
const loading = ref(true), failed = ref(false), saving = ref(false), testing = ref(false), confirming = ref(false)
const enabled = ref(false), address = ref(''), port = ref<number | null>(2083), timeoutMs = ref<number | null>(3000), secret = ref('')
const username = ref(''), password = ref(''), result = ref<RadiusTestResult | null>(null)
const transport = ref<'udp' | 'tls'>('tls'), secondaryAddress = ref(''), secondaryPort = ref<number | null>(2083), secondaryName = ref('')
const serverName = ref(''), caCert = ref(''), clientCert = ref(''), clientKey = ref('')
const recoveryPassword = ref(''), recoveryToken = ref(''), recoveryConfirm = ref(false), recovering = ref(false)
const history = ref<RadiusHistoryEntry[]>([]), historyLoading = ref(false), historyFailed = ref(false)
const migrationRequired = computed(() => !!saved.value && !saved.value.labUdpAllowed && saved.value.transport === 'udp' && saved.value.source !== 'none')
const recoveryRequired = computed(() => saved.value?.configurationState === 'corrupt' || saved.value?.configurationState === 'recovery')
function historyDate(timestamp: string): string { const date = new Date(timestamp); return Number.isNaN(date.getTime()) ? key('historyUnknownDate') : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'medium' }).format(date) }
const corrupt = computed(() => saved.value?.configurationState === 'corrupt')
const extraDirty = computed(() => transport.value !== (saved.value?.transport ?? 'udp') || secondaryAddress.value !== (saved.value?.secondary?.address ?? '') || (secondaryAddress.value !== '' && (secondaryPort.value !== saved.value?.secondary?.port || secondaryName.value !== (saved.value?.secondary?.serverName ?? ''))) || serverName.value !== (saved.value?.tls?.serverName ?? '') || !!caCert.value || !!clientCert.value || !!clientKey.value)
function changeTransport(): void { port.value = transport.value === 'tls' ? 2083 : 1812; secondaryPort.value = port.value }
async function loadHistory(): Promise<void> { historyLoading.value = true; historyFailed.value = false; try { history.value = (await radiusIntegrationService.history()).data.entries } catch { historyFailed.value = true } finally { historyLoading.value = false } }
async function recover(): Promise<void> {
  recoveryConfirm.value = false
  if (!saved.value?.canRecover || busy.value || !recoveryPassword.value || !recoveryToken.value) return
  recovering.value = true
  try { apply((await radiusIntegrationService.recover({password: recoveryPassword.value, token: recoveryToken.value})).data); message.success(key('saved')) } catch { message.error(key('recoveryError')) } finally { recoveryPassword.value = ''; recoveryToken.value = ''; recovering.value = false }
}
const busy = computed(() => loading.value || saving.value || testing.value || recovering.value)
const readOnly = computed(() => saved.value?.readOnly === true || corrupt.value)
const dirty = computed(() => !!saved.value && (enabled.value !== saved.value.enabled || address.value !== (saved.value.address ?? '') || port.value !== saved.value.port || timeoutMs.value !== saved.value.timeoutMs || secret.value !== '' || extraDirty.value))
const configured = computed(() => saved.value?.transport === 'tls' ? !!(saved.value.tls?.hasCaCert && saved.value.tls.hasClientCert && saved.value.tls.hasClientKey) : saved.value?.labUdpAllowed === true && saved.value.hasSecret === true)
const canEnable = computed(() => saved.value?.recoveryReady && !saved.value.ssoRequired)
function apply(data: RadiusConfigPublic): void {
  const migrate = data.transport === 'udp' && !data.labUdpAllowed
  transport.value = migrate ? 'tls' : data.transport ?? 'tls'; secondaryAddress.value = data.secondary?.address ?? ''; secondaryPort.value = migrate ? 2083 : data.secondary?.port ?? (transport.value === 'tls' ? 2083 : 1812); secondaryName.value = data.secondary?.serverName ?? ''; serverName.value = data.tls?.serverName ?? ''; caCert.value = ''; clientCert.value = ''; clientKey.value = '';
  saved.value = data; enabled.value = data.enabled; address.value = data.address ?? ''; port.value = migrate ? 2083 : data.port; timeoutMs.value = data.timeoutMs; secret.value = ''; result.value = null
}
async function load(): Promise<void> {
  loading.value = true; failed.value = false
  try { apply((await radiusIntegrationService.get()).data) } catch { failed.value = true } finally { loading.value = false }
}
function requestSave(): void {
  if (busy.value || readOnly.value || !saved.value || (transport.value === 'udp' && !saved.value.labUdpAllowed) || (enabled.value && !canEnable.value)) return
  if (!address.value.trim() || !port.value || !timeoutMs.value || (transport.value === 'udp' && !secret.value && !saved.value.hasSecret) || (secret.value && !/^[!-~]{32,128}$/.test(secret.value))) { message.warning(key('required')); return }
  if (transport.value === 'tls' && (!serverName.value || (!caCert.value && !saved.value.tls?.hasCaCert) || (!clientCert.value && !saved.value.tls?.hasClientCert) || (!clientKey.value && !saved.value.tls?.hasClientKey))) { message.warning(key('tlsHelp')); return }
  if (enabled.value || saved.value.enabled) confirming.value = true
  else void save()
}
async function save(): Promise<void> {
  confirming.value = false
  if (busy.value || readOnly.value || !saved.value || (transport.value === 'udp' && !saved.value.labUdpAllowed) || (enabled.value && !canEnable.value)) return
  saving.value = true
  try { apply((await radiusIntegrationService.save({ transport: transport.value, secondary: secondaryAddress.value ? {address: secondaryAddress.value.trim(), port: secondaryPort.value!, ...(transport.value === 'tls' ? {serverName: secondaryName.value.trim()} : {})} : null, ...(transport.value === 'tls' ? {tls: {serverName: serverName.value.trim(), ...(caCert.value ? {caCert: caCert.value} : {}), ...(clientCert.value ? {clientCert: clientCert.value} : {}), ...(clientKey.value ? {clientKey: clientKey.value} : {})}} : {}), enabled: enabled.value, address: address.value.trim(), port: port.value!, timeoutMs: timeoutMs.value!, ...(secret.value ? { secret: secret.value } : {}) })).data); message.success(key('saved')) }
  catch { message.error(key('saveError')) } finally { saving.value = false; secret.value = ''; caCert.value = ''; clientCert.value = ''; clientKey.value = '' }
}
async function test(): Promise<void> {
  if (busy.value || dirty.value || !configured.value || !username.value || !password.value) return
  testing.value = true; result.value = null
  try { result.value = (await radiusIntegrationService.test({ username: username.value, password: password.value })).data }
  catch { message.error(key('unavailable')) }
  finally { username.value = ''; password.value = ''; testing.value = false }
}
onMounted(() => { void load(); void loadHistory() })
</script>
<template>
  <NCard
    data-testid="radius-integration-card"
    :bordered="false"
    class="mb-4"
    style="background: var(--na-surface-raised)"
  >
    <div class="flex items-center gap-3 flex-wrap mb-2">
      <h3 class="font-semibold">
        {{ key('title') }}
      </h3><NTag
        v-if="saved"
        :type="recoveryRequired || migrationRequired ? 'warning' : saved.enabled ? 'success' : 'default'"
      >
        {{ key(recoveryRequired ? 'recoveryRequired' : migrationRequired ? 'migrationRequired' : saved.enabled ? 'enabled' : 'disabled') }}
      </NTag>
    </div>
    <p class="mb-4 text-sm">
      {{ key('description') }}
    </p>
    <NSpin :show="loading">
      <NAlert
        v-if="failed"
        type="error"
      >
        <p>{{ key('loadError') }}</p><NButton @click="load">
          {{ key('retry') }}
        </NButton>
      </NAlert>
      <template v-else-if="saved">
        <NAlert
          v-if="migrationRequired"
          type="warning"
          class="mb-4"
        >
          {{ key('migrationHelp') }}
        </NAlert>
        <NAlert
          v-if="corrupt || saved.configurationState === 'recovery'"
          type="warning"
          class="mb-4"
        >
          {{ key('corruption') }}
        </NAlert>
        <section
          v-if="saved.canRecover"
          class="mb-4"
        >
          <p>{{ key('recoveryHelp') }}</p>
          <NFormItem :label="key('recoveryPassword')">
            <NInput
              v-model:value="recoveryPassword"
              type="password"
              autocomplete="current-password"
              :input-props="{'aria-label': key('recoveryPassword')}"
              :disabled="busy"
            />
          </NFormItem>
          <NFormItem :label="key('recoveryToken')">
            <NInput
              v-model:value="recoveryToken"
              :input-props="{'aria-label': key('recoveryToken'), inputmode: 'numeric'}"
              :disabled="busy"
            />
          </NFormItem>
          <NButton
            :disabled="busy || !recoveryPassword || !recoveryToken"
            @click="recoveryConfirm = true"
          >
            {{ key('recover') }}
          </NButton>
        </section>
        <NFormItem :label="key('transport')">
          <select
            v-model="transport"
            :aria-label="key('transport')"
            :disabled="busy || readOnly"
            class="rounded p-2 bg-transparent border"
            @change="changeTransport"
          >
            <option
              v-if="saved.labUdpAllowed"
              value="udp"
            >
              RADIUS / UDP
            </option><option value="tls">
              RadSec / TLS
            </option>
          </select>
        </NFormItem>
        <section v-if="transport === 'tls'">
          <p class="mb-3">
            {{ key('tlsHelp') }}
          </p>
          <NFormItem :label="key('serverName')">
            <NInput
              v-model:value="serverName"
              :input-props="{'aria-label': key('serverName')}"
              :disabled="busy || readOnly"
            />
          </NFormItem>
          <NFormItem
            v-for="field in (['caCert', 'clientCert', 'clientKey'] as const)"
            :key="field"
            :label="key(field)"
          >
            <NInput
              :value="field === 'caCert' ? caCert : field === 'clientCert' ? clientCert : clientKey"
              type="textarea"
              :input-props="{'aria-label': key(field), autocomplete: 'off'}"
              :disabled="busy || readOnly"
              :placeholder="key('pemPreserve')"
              @update:value="value => { if (field === 'caCert') caCert = value; else if (field === 'clientCert') clientCert = value; else clientKey = value }"
            />
          </NFormItem>
        </section>
        <section class="mb-4">
          <h4>{{ key('secondary') }}</h4><p>{{ key('secondaryHelp') }}</p>
          <NFormItem :label="key('secondaryAddress')">
            <NInput
              v-model:value="secondaryAddress"
              :input-props="{'aria-label': key('secondaryAddress')}"
              :disabled="busy || readOnly"
            />
          </NFormItem>
          <template v-if="secondaryAddress">
            <NFormItem :label="key('secondaryPort')">
              <NInputNumber
                v-model:value="secondaryPort"
                :min="1"
                :max="65535"
                :input-props="{'aria-label': key('secondaryPort')}"
                :disabled="busy || readOnly"
              />
            </NFormItem><NFormItem
              v-if="transport === 'tls'"
              :label="key('secondaryName')"
            >
              <NInput
                v-model:value="secondaryName"
                :input-props="{'aria-label': key('secondaryName')}"
                :disabled="busy || readOnly"
              />
            </NFormItem>
          </template>
        </section>

        <NAlert
          v-if="saved.readOnly"
          type="info"
          class="mb-4"
        >
          {{ key('file') }}
        </NAlert>
        <NAlert
          v-if="!saved.recoveryReady"
          type="warning"
          class="mb-4"
        >
          {{ key('recovery') }}
        </NAlert>
        <NAlert
          v-if="saved.ssoRequired"
          type="warning"
          class="mb-4"
        >
          {{ key('sso') }}
        </NAlert>
        <NAlert
          v-if="saved.enabled || !saved.localLoginEnabled"
          type="info"
          class="mb-4"
        >
          {{ key('policy') }}
        </NAlert>
        <NFormItem :label="key('enable')">
          <NSwitch
            v-model:value="enabled"
            :aria-label="key('enable')"
            :disabled="busy || readOnly || (!enabled && !canEnable)"
          />
        </NFormItem>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-x-4">
          <NFormItem :label="key('address')">
            <NInput
              v-model:value="address"
              :input-props="{ 'aria-label': key('address') }"
              :disabled="busy || readOnly"
            />
          </NFormItem>
          <NFormItem :label="key('port')">
            <NInputNumber
              v-model:value="port"
              :input-props="{ 'aria-label': key('port') }"
              :min="1"
              :max="65535"
              :precision="0"
              :disabled="busy || readOnly"
            />
          </NFormItem>
          <NFormItem :label="key('timeout')">
            <NInputNumber
              v-model:value="timeoutMs"
              :input-props="{ 'aria-label': key('timeout') }"
              :min="500"
              :max="5000"
              :precision="0"
              :disabled="busy || readOnly"
            />
          </NFormItem>
        </div>
        <NFormItem
          v-if="transport === 'udp'"
          :label="key('secret')"
        >
          <NInput
            v-model:value="secret"
            type="password"
            autocomplete="new-password"
            :input-props="{ 'aria-label': key('secret') }"
            :placeholder="key(saved.hasSecret ? 'secretSaved' : 'secretNew')"
            :disabled="busy || readOnly"
          />
        </NFormItem>
        <NButton
          v-if="!readOnly"
          type="primary"
          :loading="saving"
          :disabled="busy || !dirty"
          @click="requestSave"
        >
          {{ key('save') }}
        </NButton>
        <section class="mt-6">
          <h4 class="font-semibold mb-2">
            {{ key('testTitle') }}
          </h4><p class="text-sm mb-4">
            {{ key('testHelp') }}
          </p>
          <NAlert
            v-if="dirty"
            type="info"
            class="mb-4"
          >
            {{ key('dirty') }}
          </NAlert>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-4">
            <NFormItem :label="key('username')">
              <NInput
                v-model:value="username"
                autocomplete="off"
                :input-props="{ 'aria-label': key('username') }"
                :disabled="busy || dirty || !configured"
              />
            </NFormItem>
            <NFormItem :label="key('password')">
              <NInput
                v-model:value="password"
                type="password"
                autocomplete="new-password"
                :input-props="{ 'aria-label': key('password') }"
                :disabled="busy || dirty || !configured"
              />
            </NFormItem>
          </div>
          <NButton
            :loading="testing"
            :disabled="busy || dirty || !configured || !username || !password"
            @click="test"
          >
            {{ key('test') }}
          </NButton>
          <NAlert
            v-if="result"
            class="mt-4"
            :type="result.status === 'accepted' ? 'success' : 'warning'"
            role="status"
          >
            {{ key(result.status) }}
          </NAlert>
        </section>
      </template>
    </NSpin>
    <section class="mt-6">
      <h4>{{ key('history') }}</h4><p class="text-sm mb-2">
        {{ key('historyRetention') }}
      </p><NButton
        :loading="historyLoading"
        @click="loadHistory"
      >
        {{ key('refreshHistory') }}
      </NButton><NAlert
        v-if="historyFailed"
        type="error"
      >
        {{ key('historyError') }}
      </NAlert><p v-else-if="!history.length">
        {{ key('historyEmpty') }}
      </p><ul v-else>
        <li
          v-for="(entry, index) in history"
          :key="index"
          class="py-2 border-b text-sm break-words"
        >
          {{ historyDate(entry.timestamp) }} · {{ key('historySource.' + entry.source) }} · {{ entry.transport === 'tls' ? 'RadSec / TLS' : 'RADIUS / UDP' }} · {{ key('historyEndpoint.' + entry.endpoint) }} · {{ key('historyStatus.' + entry.status) }} · {{ entry.latencyMs }} ms <span v-if="entry.category">· {{ key('historyCategory.' + entry.category) }}</span>
        </li>
      </ul>
    </section>
    <NModal
      v-model:show="recoveryConfirm"
      preset="dialog"
      :title="key('recover')"
      :content="key('recoveryHelp')"
      :positive-text="key('continue')"
      :negative-text="key('cancel')"
      @positive-click="recover"
    />
    <NModal
      v-model:show="confirming"
      preset="dialog"
      :title="key('confirmTitle')"
      :content="key('confirm')"
      :positive-text="key('continue')"
      :negative-text="key('cancel')"
      @positive-click="save"
    />
  </NCard>
</template>
