/**
 * Migration 012: Multi-provider email routing
 *
 * Tables:
 *   - providers           Upstream SMTP relays (SendGrid, Mailgun, SES, own relay, …)
 *   - provider_domains    Many-to-many mapping between providers and verified domains,
 *                         with per-domain priority override.
 *
 * Invariants:
 *   - smtp_pass is encrypted at rest by the application layer (AES-256-GCM, same
 *     scheme as dkim_private_key). Never store cleartext secrets here.
 *   - weight >= 0 (weight=0 acts as "inactive for routing" without flipping is_active).
 *   - priority is 1..100 where lower values are preferred (1 = primary).
 */

exports.up = (pgm) => {
  pgm.createType('provider_type', [
    'smtp',
    'sendgrid',
    'mailgun',
    'ses',
    'postmark',
    'sparkpost',
    'custom',
  ]);

  pgm.createType('smtp_encryption', [
    'none',
    'ssl',
    'tls',
    'starttls',
  ]);

  pgm.createTable('providers', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    name: {
      type: 'varchar(100)',
      notNull: true,
    },
    type: {
      type: 'provider_type',
      notNull: true,
      default: pgm.func("'smtp'"),
    },
    smtp_host: {
      type: 'varchar(255)',
      default: null,
    },
    smtp_port: {
      type: 'integer',
      default: null,
      check: 'smtp_port IS NULL OR (smtp_port > 0 AND smtp_port <= 65535)',
    },
    smtp_user: {
      type: 'varchar(255)',
      default: null,
    },
    // Encrypted at rest (AES-256-GCM via src/utils/encryption.js).
    smtp_pass: {
      type: 'text',
      default: null,
    },
    encryption: {
      type: 'smtp_encryption',
      notNull: true,
      default: pgm.func("'tls'"),
    },
    weight: {
      type: 'integer',
      notNull: true,
      default: 1,
      check: 'weight >= 0',
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
    },
    max_connections: {
      type: 'integer',
      notNull: true,
      default: 10,
      check: 'max_connections > 0 AND max_connections <= 1000',
    },
    // Soft health tracking used by the routing service for automatic fail-out.
    failure_count: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    last_failure_at: {
      type: 'timestamptz',
      default: null,
    },
    last_success_at: {
      type: 'timestamptz',
      default: null,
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

  pgm.createIndex('providers', 'is_active');
  pgm.createIndex('providers', 'type');
  pgm.createIndex('providers', ['is_active', 'weight'], {
    name: 'idx_providers_active_weight',
  });
  pgm.createIndex('providers', 'name', { unique: true });

  pgm.createTable('provider_domains', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    provider_id: {
      type: 'uuid',
      notNull: true,
      references: 'providers(id)',
      onDelete: 'CASCADE',
    },
    domain_id: {
      type: 'uuid',
      notNull: true,
      references: 'domains(id)',
      onDelete: 'CASCADE',
    },
    priority: {
      type: 'integer',
      notNull: true,
      default: 1,
      check: 'priority >= 1 AND priority <= 100',
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('provider_domains', 'provider_id');
  pgm.createIndex('provider_domains', 'domain_id');
  pgm.createIndex('provider_domains', ['provider_id', 'domain_id'], {
    unique: true,
    name: 'uq_provider_domains_pair',
  });
  pgm.createIndex('provider_domains', ['domain_id', 'priority'], {
    name: 'idx_provider_domains_domain_priority',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('provider_domains');
  pgm.dropTable('providers');
  pgm.dropType('smtp_encryption');
  pgm.dropType('provider_type');
};
