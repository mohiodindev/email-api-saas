/**
 * Migration: Add missing index on email_logs.message_id
 *
 * The message_id column is used by webhook status updates (WHERE message_id = $1)
 * but had no index, causing full table scans on every webhook call.
 */

exports.up = (pgm) => {
  pgm.createIndex('email_logs', 'message_id', {
    name: 'idx_email_logs_message_id',
    where: 'message_id IS NOT NULL',
  });
};

exports.down = (pgm) => {
  pgm.dropIndex('email_logs', 'message_id', {
    name: 'idx_email_logs_message_id',
  });
};
