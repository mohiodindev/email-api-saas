/**
 * Migration: Create domains table
 * Tracks domain verification and DNS record status
 */

exports.up = (pgm) => {
  pgm.createType('domain_verification_status', [
    'pending',
    'verified',
    'failed',
  ]);

  pgm.createType('dns_record_status', [
    'pending',
    'valid',
    'invalid',
    'not_found',
  ]);

  pgm.createTable('domains', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('uuid_generate_v4()'),
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    domain_name: {
      type: 'varchar(255)',
      notNull: true,
    },
    verification_status: {
      type: 'domain_verification_status',
      notNull: true,
      default: 'pending',
    },
    verification_token: {
      type: 'varchar(255)',
      notNull: true,
    },
    is_verified: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    verified_at: {
      type: 'timestamptz',
      default: null,
    },
    spf_record: {
      type: 'text',
      default: null,
    },
    spf_status: {
      type: 'dns_record_status',
      notNull: true,
      default: 'pending',
    },
    dkim_record: {
      type: 'text',
      default: null,
    },
    dkim_selector: {
      type: 'varchar(100)',
      default: null,
    },
    dkim_private_key: {
      type: 'text',
      default: null,
    },
    dkim_status: {
      type: 'dns_record_status',
      notNull: true,
      default: 'pending',
    },
    dmarc_record: {
      type: 'text',
      default: null,
    },
    dmarc_status: {
      type: 'dns_record_status',
      notNull: true,
      default: 'pending',
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
    },
    last_checked_at: {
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

  // Unique constraint: one domain per user
  pgm.createIndex('domains', ['user_id', 'domain_name'], { unique: true });
  pgm.createIndex('domains', 'user_id');
  pgm.createIndex('domains', 'domain_name');
  pgm.createIndex('domains', 'is_verified');
};

exports.down = (pgm) => {
  pgm.dropTable('domains');
  pgm.dropType('dns_record_status');
  pgm.dropType('domain_verification_status');
};
