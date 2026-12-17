ALTER TABLE `sftp_transfers` DROP CHECK `sftp_transfer_state`;
ALTER TABLE `sftp_transfers` ADD CONSTRAINT `sftp_transfer_state` CHECK (`state` IN ('created','receiving','paused','verifying','ready','conflict','publishing','completed','cancelled','failed','unknown','expired'));
CREATE TABLE `sftp_transfer_chunks` (
  `transfer_id` CHAR(36) NOT NULL,
  `index` INTEGER NOT NULL,
  `offset` INTEGER NOT NULL,
  `size` INTEGER NOT NULL,
  `hash` CHAR(64) NOT NULL,
  PRIMARY KEY (`transfer_id`, `index`),
  CONSTRAINT `sftp_chunk_bounds` CHECK (`index` >= 0 AND `index` < 32 AND `offset` >= 0 AND `size` > 0 AND `size` <= 1048576 AND `offset` + `size` <= 33554432),
  CONSTRAINT `sftp_chunks_transfer_fkey` FOREIGN KEY (`transfer_id`) REFERENCES `sftp_transfers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
