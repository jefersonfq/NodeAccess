-- NA-0226 — reversão manual da migração 20261220120000_user_devices (MySQL 8.4).
-- Perde só o histórico de dispositivos e as políticas por tenant. Os eventos NEW_DEVICE_LOGIN
-- do auth_logs são preservados como LOGIN, para o enum voltar ao conjunto anterior.
UPDATE `auth_logs` SET `event_type` = 'LOGIN' WHERE `event_type` = 'NEW_DEVICE_LOGIN';
ALTER TABLE `auth_logs` MODIFY `event_type` ENUM('LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'LOGIN_BLOCKED', 'MFA_VERIFIED', 'MFA_FAILED', 'SSO_LOGIN', 'PASSWORD_RESET', 'PASSWORD_CHANGED') NOT NULL;
DROP INDEX `sessions_user_active_login_ref_idx` ON `sessions`;
ALTER TABLE `sessions` DROP COLUMN `login_session_ref`;
DROP TABLE `tenant_device_policies`;
DROP TABLE `user_devices`;
DELETE FROM `_prisma_migrations` WHERE `migration_name` = '20261220120000_user_devices';
