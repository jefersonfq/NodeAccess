CREATE TABLE `sftp_transfers` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` INTEGER NOT NULL, `actor_id` INTEGER NOT NULL, `host_id` INTEGER NOT NULL,
  `auth_binding` CHAR(64) NOT NULL, `idempotency_key_hash` CHAR(64) NOT NULL, `request_fingerprint` CHAR(64) NOT NULL,
  `directory` TEXT NOT NULL, `requested_name` VARCHAR(255) NOT NULL, `final_path` TEXT NULL,
  `size` INTEGER NOT NULL, `state` VARCHAR(16) NOT NULL DEFAULT 'created', `revision` INTEGER NOT NULL DEFAULT 0,
  `cancel_requested` BOOLEAN NOT NULL DEFAULT false, `temp_directory` TEXT NULL, `marker_hash` CHAR(64) NULL,
  `content_hash` CHAR(64) NULL, `confirmed_bytes` INTEGER NOT NULL DEFAULT 0, `route` JSON NULL,
  `cleanup` VARCHAR(16) NOT NULL DEFAULT 'none', `writer_state` VARCHAR(16) NOT NULL DEFAULT 'none',
  `claim_owner` CHAR(36) NULL, `slot_held` BOOLEAN NOT NULL DEFAULT false, `reservation_released_at` DATETIME(3) NULL,
  `error_code` VARCHAR(96) NULL, `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `sftp_transfers_tenant_id_actor_id_idempotency_key_hash_key` (`tenant_id`, `actor_id`, `idempotency_key_hash`),
  INDEX `sftp_transfers_tenant_id_actor_id_created_at_id_idx` (`tenant_id`, `actor_id`, `created_at`, `id`),
  CONSTRAINT `sftp_transfer_size` CHECK (`size` >= 0 AND `size` <= 33554432),
  CONSTRAINT `sftp_transfer_revision` CHECK (`revision` >= 0),
  CONSTRAINT `sftp_transfer_state` CHECK (`state` IN ('created','receiving','verifying','ready','conflict','publishing','completed','cancelled','failed','unknown','expired')),
  CONSTRAINT `sftp_transfer_cleanup` CHECK (`cleanup` IN ('none','pending','cleaning','removed','unknown')),
  CONSTRAINT `sftp_transfer_writer` CHECK (`writer_state` IN ('none','active','closed','unknown'))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `sftp_transfer_events` (
  `id` CHAR(36) NOT NULL, `transfer_id` CHAR(36) NOT NULL, `revision` INTEGER NOT NULL,
  `tenant_id` INTEGER NOT NULL, `actor_id` INTEGER NOT NULL, `host_id` INTEGER NOT NULL,
  `state` VARCHAR(16) NOT NULL, `payload` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `sftp_transfer_events_transfer_id_revision_key` (`transfer_id`, `revision`),
  INDEX `sftp_transfer_events_tenant_id_created_at_id_idx` (`tenant_id`, `created_at`, `id`),
  INDEX `sftp_transfer_events_tenant_id_transfer_id_idx` (`tenant_id`, `transfer_id`),
  CONSTRAINT `sftp_transfer_events_transfer_id_fkey` FOREIGN KEY (`transfer_id`) REFERENCES `sftp_transfers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `sftp_transfer_quotas` (
  `tenant_id` INTEGER NOT NULL, `actor_id` INTEGER NOT NULL,
  `operations` INTEGER NOT NULL DEFAULT 0, `reserved_bytes` BIGINT NOT NULL DEFAULT 0, `active_effects` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`tenant_id`, `actor_id`),
  CONSTRAINT `sftp_quota_nonnegative` CHECK (`operations` >= 0 AND `reserved_bytes` >= 0 AND `active_effects` >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
