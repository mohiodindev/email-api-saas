/**
 * Migration 018: Bounce Events
 *
 * Stores inbound bounce/complaint notifications from providers
 * (SES SNS, SendGrid Event Webhook, Mailgun webhooks).
 *
 * Auto-suppression: hard bounces and complaints automatically add
 * the recipient to the suppression_list table.
 */

exports.up = (pgm) => {
  pgm.createType('bounce_type', ['hard', 'soft', 'complaint', 'unsubscribe', 'unknown']);
  pgm.createType('bounce_provider', ['ses', 'sendgrid', 'mailgun', 'postmark', 'custom']);

  pgm.createTable('bounce_events', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    email: {
      type: 'citext',
      notNull: true,
    },
    bounce_type: {
      type: 'bounce_type',
      notNull: true,
      default: pgm.func("'unknown'"),
    },
    provider: {
      type: 'bounce_provider',
      notNull: true,
    },
    provider_event_id: {
      type: 'varchar(255)',
      default: null,
    },
    email_log_id: {
      type: 'uuid',
      default: null,
      references: 'email_logs(id)',
      onDelete: 'SET NULL',
    },
    raw_payload: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
    },
    diagnostic_code: {
      type: 'text',
      default: null,
    },
    suppressed: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('bounce_events', 'user_id');
  pgm.createIndex('bounce_events', 'email');
  pgm.createIndex('bounce_events', 'bounce_type');
  pgm.createIndex('bounce_events', 'created_at');
  pgm.createIndex('bounce_events', ['user_id', 'email'], {
    name: 'idx_bounce_events_user_email',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('bounce_events');
  pgm.dropType('bounce_provider');
  pgm.dropType('bounce_type');
};
