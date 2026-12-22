-- NA-0226 — connected devices: recognised browsers, per-tenant retention/alert, and the login session
-- that opened each terminal/graphical session (so disconnecting one session closes its terminals).
CREATE TABLE `user_devices` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `tenant_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `device_hash` CHAR(64) NOT NULL,
  `browser` VARCHAR(40) NULL,
  `os` VARCHAR(40) NULL,
  `label` VARCHAR(60) NULL,
  `first_ip` VARCHAR(64) NULL,
  `last_ip` VARCHAR(64) NULL,
  `last_auth_method` VARCHAR(20) NULL,
  `login_count` INTEGER NOT NULL DEFAULT 1,
  `first_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `acknowledged_at` DATETIME(3) NULL,
  `alerted` BOOLEAN NOT NULL DEFAULT false,
  UNIQUE INDEX `user_devices_user_hash_key`(`user_id`, `device_hash`),
  INDEX `user_devices_tenant_seen_idx`(`tenant_id`, `last_seen_at`),
  INDEX `user_devices_tenant_first_idx`(`tenant_id`, `first_seen_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `user_devices_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `user_devices_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `tenant_device_policies` (
  `tenant_id` INTEGER NOT NULL,
  `retention_days` INTEGER NOT NULL DEFAULT 90,
  `new_device_alert_enabled` BOOLEAN NOT NULL DEFAULT true,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`tenant_id`),
  CONSTRAINT `tenant_device_policies_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `sessions` ADD COLUMN `login_session_ref` CHAR(32) NULL;
CREATE INDEX `sessions_user_active_login_ref_idx` ON `sessions`(`user_id`, `active`, `login_session_ref`);

ALTER TABLE `auth_logs` MODIFY `event_type` ENUM('LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'LOGIN_BLOCKED', 'MFA_VERIFIED', 'MFA_FAILED', 'SSO_LOGIN', 'PASSWORD_RESET', 'PASSWORD_CHANGED', 'NEW_DEVICE_LOGIN') NOT NULL;
