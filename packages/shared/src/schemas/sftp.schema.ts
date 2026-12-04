import { z } from 'zod'

export const SftpEntrySchema = z.object({
  name:        z.string(),
  path:        z.string(),
  type:        z.enum(['file', 'directory', 'symlink']),
  size:        z.number(),
  permissions: z.string(),
  owner:       z.number(),
  group:       z.number(),
  modifiedAt:  z.string(),
})

export type SftpEntry = z.infer<typeof SftpEntrySchema>

export const SftpListResponseSchema = z.object({
  entries: z.array(SftpEntrySchema),
  path:    z.string(),
})

export type SftpListResponse = z.infer<typeof SftpListResponseSchema>

/** Maximum buffered browser transfer / SFTP upload size. */
export const SFTP_TRANSFER_MAX_BYTES = 32 * 1024 * 1024
