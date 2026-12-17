import type {} from '@fastify/multipart'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { SftpTransfer } from '@prisma/client'
import { requireAuth } from '../../shared/guards.js'
import { authenticatedSftpHandler, sftpPrincipal } from './sftp-principal.js'
import type { SftpTransferService } from './sftp-transfer.service.js'
import { TRANSFER_CHUNK_BYTES, TRANSFER_MAX_BYTES, transferAuthBinding, transferError, transferProjection } from './sftp-transfer-state.js'
import { SftpChunkAdmission } from './sftp-chunk-admission.js'

function projection(row: SftpTransfer): ReturnType<typeof transferProjection> & { sameSession: boolean } {
  const value = transferProjection(row)
  const sameSession = row.authBinding === transferAuthBinding(sftpPrincipal.getStore()!)
  return { ...value, sameSession, actions: sameSession ? value.actions : { send: false, resume: false, publish: false, cancel: false, cleanup: false, inspect: false } }
}
const hostParams = { type: 'object', required: ['hostId'], properties: { hostId: { type: 'integer', minimum: 1 } }, additionalProperties: false }
const transferParams = { ...hostParams, required: ['hostId', 'id'], properties: { ...hostParams.properties, id: { type: 'string', format: 'uuid' } } }
const revisionBody = { type: 'object', required: ['revision'], properties: { revision: { type: 'integer', minimum: 0 } }, additionalProperties: false }
function params(request: FastifyRequest): { hostId: number; id: string } { return request.params as { hostId: number; id: string } }

export function sftpTransferRoutes(app: FastifyInstance, service: SftpTransferService): Promise<void> {
  const admission = new SftpChunkAdmission()
  app.addHook('onResponse', (request, _reply, done) => { admission.release(request); done() })
  app.addHook('onError', (request, _reply, _error, done) => { admission.release(request); done() })
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: TRANSFER_CHUNK_BYTES }, (_request, body, done) => done(null, body))
  const handler = (action: (request: FastifyRequest, reply: FastifyReply) => Promise<void>): ReturnType<typeof authenticatedSftpHandler> => authenticatedSftpHandler(action)
  app.get('/:hostId/transfers/:id/chunks', { preHandler: [requireAuth], schema: { params: transferParams }, handler: handler(async (request, reply) => {
    const { hostId, id } = params(request); await reply.send({ chunks: await service.confirmedChunks(hostId, id), chunkBytes: TRANSFER_CHUNK_BYTES })
  }) })
  for (const action of ['prepareChunks', 'finishChunks'] as const) {
    app.post(`/:hostId/transfers/:id/${action === 'prepareChunks' ? 'prepare' : 'finish'}`, {
      preHandler: [requireAuth], schema: { params: transferParams, body: revisionBody }, handler: handler(async (request, reply) => {
        const { hostId, id } = params(request)
        await reply.send(projection(await service[action](hostId, id, (request.body as { revision: number }).revision)))
      }),
    })
  }
  app.put('/:hostId/transfers/:id/chunks/:index', { onRequest: [requireAuth, (request, _reply, done): void => { admission.acquire(request); done() }],
    preValidation: (request, _reply, done): void => { admission.parsed(request); done() }, bodyLimit: TRANSFER_CHUNK_BYTES,
    schema: { params: { ...transferParams, required: [...transferParams.required, 'index'], properties: { ...transferParams.properties, index: { type: 'integer', minimum: 0, maximum: 31 } } },
      querystring: { ...revisionBody, required: ['revision', 'offset', 'hash'], properties: { ...revisionBody.properties,
        offset: { type: 'integer', minimum: 0, maximum: TRANSFER_MAX_BYTES }, hash: { type: 'string', pattern: '^[a-f0-9]{64}$' } } } },
    handler: handler(async (request, reply) => {
      const { hostId, id, index } = request.params as { hostId: number; id: string; index: number }
      const { revision, offset, hash } = request.query as { revision: number; offset: number; hash: string }
      if (!Buffer.isBuffer(request.body)) throw transferError('SFTP_INVALID_TRANSFER', 422)
      try { await reply.send(projection(await service.receiveChunk(hostId, id, revision, index, offset, hash, request.body))) }
      finally { admission.release(request) }
    }),
  })
  app.post('/:hostId/transfers', {
    preHandler: [requireAuth], schema: { params: hostParams,
      headers: { type: 'object', required: ['idempotency-key'], properties: { 'idempotency-key': { type: 'string', minLength: 16, maxLength: 128 } } },
      body: { type: 'object', required: ['directory', 'name', 'size'], additionalProperties: false,
        properties: { directory: { type: 'string', maxLength: 4096 }, name: { type: 'string', minLength: 1, maxLength: 255 }, size: { type: 'integer', minimum: 0, maximum: TRANSFER_MAX_BYTES } } } },
    handler: handler(async (request, reply) => {
      const row = await service.create(params(request).hostId, request.body as { directory: string; name: string; size: number }, String(request.headers['idempotency-key']))
      await reply.code(201).send(projection(row))
    }),
  })
  app.get('/:hostId/transfers/:id', { preHandler: [requireAuth], schema: { params: transferParams },
    handler: handler(async (request, reply) => { const { hostId, id } = params(request); await reply.send(projection(await service.get(hostId, id))) }) })
  app.put('/:hostId/transfers/:id/content', {
    preHandler: [requireAuth], bodyLimit: TRANSFER_MAX_BYTES + 256 * 1024,
    schema: { params: transferParams, querystring: revisionBody },
    handler: handler(async (request, reply) => {
      const { hostId, id } = params(request), { revision } = request.query as { revision: number }
      const row = await service.receive(hostId, id, revision, async (size, signal) => {
        const stop = (): void => { request.raw.destroy() }
        signal.addEventListener('abort', stop, { once: true })
        try {
          const part = await request.file({ limits: { fileSize: size + 1, files: 1, fields: 0, parts: 1 } })
          if (!part) throw transferError('SFTP_INVALID_TRANSFER', 422)
          if (signal.aborted) { part.file.destroy(); throw transferError('SFTP_CONTENT_TIMEOUT', 408) }
          return part.file
        } finally { signal.removeEventListener('abort', stop) }
      })
      await reply.send(projection(row))
    }),
  })
  app.post('/:hostId/transfers/:id/publish', {
    preHandler: [requireAuth], schema: { params: transferParams, body: { ...revisionBody,
      properties: { ...revisionBody.properties, name: { type: 'string', minLength: 1, maxLength: 255 }, conflictPolicy: { type: 'string', enum: ['fail', 'keep-both'], default: 'fail' } } } },
    handler: handler(async (request, reply) => {
      const { hostId, id } = params(request), body = request.body as { revision: number; name?: string; conflictPolicy: string }
      await reply.send(projection(await service.publish(hostId, id, body.revision, body.name, body.conflictPolicy === 'keep-both')))
    }),
  })
  for (const action of ['cancel', 'cleanup'] as const) {
    app.post(`/:hostId/transfers/:id/${action}`, { preHandler: [requireAuth], schema: { params: transferParams, body: revisionBody },
      handler: handler(async (request, reply) => {
        const { hostId, id } = params(request)
        const row = await service[action](hostId, id, (request.body as { revision: number }).revision)
        await reply.code(action === 'cancel' && row.cancelRequested && !['completed', 'cancelled', 'failed'].includes(row.state) ? 202 : 200).send(projection(row))
      }),
    })
  }
  app.post('/:hostId/transfers/:id/reconcile', { preHandler: [requireAuth], schema: { params: transferParams, body: revisionBody },
    handler: handler(async (request, reply) => { const { hostId, id } = params(request); await reply.send(await service.inspect(hostId, id, (request.body as { revision: number }).revision)) }),
  })
  return Promise.resolve()
}
