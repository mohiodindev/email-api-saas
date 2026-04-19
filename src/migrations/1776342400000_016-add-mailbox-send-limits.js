/**
 * Migration 016: Per-mailbox send-quota columns
 *
 * Adds daily/monthly send limits to mailboxes. Actual counters live in Redis
 * (see src/services/mailboxQuota.service.js) — these columns only define
 * the *caps*. A value of 0 means "no limit" (explicit unlimited), and NULL
 * also means "fall back to the env default" (backwards-compatible with rows
 * created before this migration).
 */

exports.up = (pgm) => {
  pgm.addColumn('mailboxes', {
    daily_send_limit: {
      type: 'integer',
      notNull: true,
      default: 1000,
      check: 'daily_send_limit >= 0 AND daily_send_limit <= 1000000',
    },
    monthly_send_limit: {
      type: 'integer',
      notNull: true,
      default: 30000,
      check: 'monthly_send_limit >= 0 AND monthly_send_limit <= 10000000',
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumn('mailboxes', ['daily_send_limit', 'monthly_send_limit']);
};
