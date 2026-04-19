/**
 * Migration 013: Outbound webhook system
 *
 * Tables:
 *   - webhooks         Tenant-configured webhook endpoints with HMAC secret.
 *   - webhook_events   One row per delivery attempt (retried rows update
 *                      attempts / status / last_error).
 *
 * The `secret` column stores the HMAC-SHA256 signing secret encrypted via
 * AES-256-GCM (see src/utils/encryption.js). It is generated server-side
 * and returned exactly once at creation time.
 */

exports.up = (pgm) => {
  pgm.createType('webhook_event_status', [
    'pending',
    'delivered',
    'failed',
    'dead_letter',
  ]);

  pgm.createType('webhook_event_type', [
    'email.sent',
    'email.delivered',
    'email.failed',
    'email.bounced',
    'email.opened',
    'email.clicked',
  ]);

  pgm.createTable('webhooks', {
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
    url: {
      type: 'text',
      notNull: true,
      check: "url ~* '^https?://'",
    },
    // Encrypted HMAC signing secret — decrypt via src/utils/encryption.decrypt().
    secret: {
      type: 'text',
      notNull: true,
    },
    // Array of event types this webhook subscribes to.
    // Empty array == subscribe to ALL.
    events: {
      type: 'text[]',
      notNull: true,
      default: '{}',
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
    },
    description: {
      type: 'text',
      default: null,
    },
    last_success_at: {
      type: 'timestamptz',
      default: null,
    },
    last_failure_at: {
      type: 'timestamptz',
      default: null,
    },
    consecutive_failures: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('webhooks', 'user_id');
  pgm.createIndex('webhooks', 'is_active');
  pgm.createIndex('webhooks', ['user_id', 'is_active'], {
    name: 'idx_webhooks_user_active',
  });

  pgm.createTable('webhook_events', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    webhook_id: {
      type: 'uuid',
      notNull: true,
      references: 'webhooks(id)',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    event_type: {
      type: 'webhook_event_type',
      notNull: true,
    },
    payload: {
      type: 'jsonb',
      notNull: true,
    },
    status: {
      type: 'webhook_event_status',
      notNull: true,
      default: 'pending',
    },
    attempts: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    last_http_status: {
      type: 'integer',
      default: null,
    },
    last_error: {
      type: 'text',
      default: null,
    },
    last_attempt_at: {
      type: 'timestamptz',
      default: null,
    },
    delivered_at: {
      type: 'timestamptz',
      default: null,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('webhook_events', 'webhook_id');
  pgm.createIndex('webhook_events', 'user_id');
  pgm.createIndex('webhook_events', 'event_type');
  pgm.createIndex('webhook_events', 'status');
  pgm.createIndex('webhook_events', 'created_at');
  pgm.createIndex('webhook_events', ['webhook_id', 'status'], {
    name: 'idx_webhook_events_webhook_status',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('webhook_events');
  pgm.dropTable('webhooks');
  pgm.dropType('webhook_event_type');
  pgm.dropType('webhook_event_status');
};
