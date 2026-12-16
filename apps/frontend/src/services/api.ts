import { apiRequestTimeout } from './api-timeout-policy'
import axios, { type AxiosError, type AxiosRequestConfig } from 'axios'
import { useAuthStore } from '@/stores/auth'
import { handleExpiredSession } from '@/services/auth-session.service'
import { isTransientBackendError, watchBackendRecovery } from '@/services/backend-recovery.service'
import { isLocalAuditExportRecoveryRequest } from '@/services/api-auth-classification'
import { isPublicAuthRequest, isPublicJitRequest, isLocalAclRecoveryRequest, isLocalWebhookRecoveryRequest, isLocalForwardingRecoveryRequest, isLocalHostImportRecoveryRequest, isLocalSftpRecoveryRequest, isLocalNetworkAccessRecoveryRequest } from '@/services/api-auth-classification'

const api = axios.create({
  baseURL: '/api/v1',
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
})

let refreshInFlight: Promise<boolean> | null = null

function refreshSessionOnce(): Promise<boolean> {
  const auth = useAuthStore()
  if (!refreshInFlight) {
    refreshInFlight = auth.refresh().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

function isRefreshRequest(config?: AxiosRequestConfig): boolean {
  const url = String(config?.url ?? '')
  return url === '/auth/refresh' || url.endsWith('/auth/refresh')
}

function isAuxiliaryPresenceRequest(config?: AxiosRequestConfig): boolean {
  const url = String(config?.url ?? '')
  return url === '/sessions/access-map' || url.endsWith('/sessions/access-map')
}

// Injeta Bearer token em todas as requisições
api.interceptors.request.use((config) => {
  if (config.timeout === api.defaults.timeout) config.timeout = apiRequestTimeout(String(config.url ?? ''))
  const auth = useAuthStore()
  if (auth.accessToken && !isPublicAuthRequest(config)) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`
  }
  return config
})

// Tenta refresh em 401; encerra a sessão web se falhar
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean }

    // A late unauthorized response cannot expire a session already cleared by logout.
    // Keep this at entry: a failed refresh can clear tokens before legitimate expiry handling.
    if (error.response?.status === 401) {
      const auth = useAuthStore()
      if (!auth.accessToken && !auth.refreshToken) return Promise.reject(error)
    }

    if (error.response?.status === 401 && isRefreshRequest(originalRequest)) {
      await handleExpiredSession()
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && isPublicAuthRequest(originalRequest)) {
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      const auth = useAuthStore()
      if (auth.isManagingTenant) {
        await auth.exitTenantManagement({ notifyServer: false }).catch(() => { /* best-effort */ })
        return Promise.reject(error)
      }

      originalRequest._retry = true
      let ok = false
      try {
        ok = await refreshSessionOnce()
      } catch (refreshError) {
        if (isTransientBackendError(refreshError) && !String(originalRequest?.url ?? '').includes('/platform/tls/') && !String(originalRequest?.url ?? '').endsWith('/settings/manual') && !isAuxiliaryPresenceRequest(originalRequest) && !isLocalSftpRecoveryRequest(originalRequest) && !isLocalNetworkAccessRecoveryRequest(originalRequest)) {
          watchBackendRecovery()
        }
        throw refreshError
      }
      if (ok) {
        const auth = useAuthStore()
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${auth.accessToken}`,
        }
        return api.request(originalRequest)
      }
      await handleExpiredSession()
    }

    // JIT and ACL dialogs handle retries locally; a global reload loses form input.
    if (isTransientBackendError(error) && !isLocalAuditExportRecoveryRequest(originalRequest) && !String(originalRequest?.url ?? '').includes('/platform/tls/') && !String(originalRequest?.url ?? '').endsWith('/settings/manual') && !isAuxiliaryPresenceRequest(originalRequest) && !isPublicJitRequest(originalRequest) && !isLocalAclRecoveryRequest(originalRequest) && !isLocalWebhookRecoveryRequest(originalRequest) && !isLocalForwardingRecoveryRequest(originalRequest) && !isLocalHostImportRecoveryRequest(originalRequest) && !isLocalSftpRecoveryRequest(originalRequest) && !isLocalNetworkAccessRecoveryRequest(originalRequest)) {
      watchBackendRecovery()
    }

    return Promise.reject(error)
  },
)

export default api
