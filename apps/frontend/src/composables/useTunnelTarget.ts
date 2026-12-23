import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { tunnelService, type TunnelTargetTestResult } from '@/services/tunnel.service'

// Closing and reopening the same form must also invalidate its outstanding request.
export function useTunnelTarget(identity: () => unknown[], target: () => {
  hostId: number | null; remoteHost: string; remotePort: number
}, notify: (result: TunnelTargetTestResult) => void, fail: (error: unknown) => void): {
  testingTarget: Ref<boolean>
  targetTestResult: Ref<TunnelTargetTestResult | null>
  testTarget: () => Promise<void>
} {
  const testingTarget = ref(false)
  const targetTestResult = ref<TunnelTargetTestResult | null>(null)
  let revision = 0
  function invalidate(): void {
    revision++
    targetTestResult.value = null
    testingTarget.value = false
  }
  watch(identity, invalidate, { flush: 'sync' })
  onBeforeUnmount(invalidate)
  async function testTarget(): Promise<void> {
    const { hostId, remoteHost, remotePort } = target()
    if (!hostId || !remoteHost.trim() || !Number.isInteger(remotePort) || remotePort < 1 || remotePort > 65535 || testingTarget.value) return
    const current = ++revision
    testingTarget.value = true
    targetTestResult.value = null
    try {
      const { data } = await tunnelService.testTarget({ hostId, remoteHost: remoteHost.trim(), remotePort })
      if (current !== revision) return
      targetTestResult.value = data
      notify(data)
    } catch (error) {
      if (current === revision) fail(error)
    } finally {
      if (current === revision) testingTarget.value = false
    }
  }
  return { testingTarget, targetTestResult, testTarget }
}
