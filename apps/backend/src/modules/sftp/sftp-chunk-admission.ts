import type { FastifyRequest } from 'fastify'
import { transferError } from './sftp-transfer-state.js'

/** Bounds body buffers independently of durable remote-effect slots, including replay requests. */
export class SftpChunkAdmission {
  private readonly requests = new Map<FastifyRequest, { actor: string; tenant: number; timer: ReturnType<typeof setTimeout>; parsed: boolean }>()
  private readonly actors = new Map<string, number>()
  private readonly tenants = new Map<number, number>()
  acquire(request: FastifyRequest): void {
    const principal = request.jwtUser!, tenant = principal.tenantId, actor = `${tenant}:${principal.sub}`
    if (this.requests.size >= 8 || (this.actors.get(actor) ?? 0) >= 1 || (this.tenants.get(tenant) ?? 0) >= 4) throw transferError('SFTP_CAPACITY_EXCEEDED', 429)
    const timer = setTimeout(() => { request.raw.destroy(); this.release(request) }, 30_000)
    timer.unref()
    this.requests.set(request, { actor, tenant, timer, parsed: false }); this.actors.set(actor, (this.actors.get(actor) ?? 0) + 1); this.tenants.set(tenant, (this.tenants.get(tenant) ?? 0) + 1)
    request.raw.once('aborted', () => { if (!this.requests.get(request)?.parsed) this.release(request) })
  }
  release(request: FastifyRequest): void {
    const entry = this.requests.get(request)
    if (!entry) return
    clearTimeout(entry.timer); this.requests.delete(request)
    const actorCount = (this.actors.get(entry.actor) ?? 1) - 1, tenantCount = (this.tenants.get(entry.tenant) ?? 1) - 1
    if (actorCount) this.actors.set(entry.actor, actorCount); else this.actors.delete(entry.actor)
    if (tenantCount) this.tenants.set(entry.tenant, tenantCount); else this.tenants.delete(entry.tenant)
  }
  parsed(request: FastifyRequest): void {
    const entry = this.requests.get(request)
    if (entry) { entry.parsed = true; clearTimeout(entry.timer) } // Keep memory reserved until the handler settles, even if HTTP disconnects.
  }
}
