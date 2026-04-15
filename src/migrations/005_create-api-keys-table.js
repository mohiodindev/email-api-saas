/**
 * Migration: Create api_keys table
 * API keys are bound to a specific domain
 */

exports.up = (pgm) => {
  pgm.createType('api_key_status', [
    'active',
    'revoked',
    'expired',
  ]);

  pgm.createTable('api_keys', {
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
    domain_id: {
      type: 'uuid',
      notNull: true,
      references: 'domains(id)',
      onDelete: 'CASCADE',
    },
    key_name: {
      type: 'varchar(255)',
      notNull: true,
    },
    key_prefix: {
      type: 'varchar(10)',
      notNull: true,
    },
    key_hash: {
      type: 'varchar(255)',
      notNull: true,
      unique: true,
    },
    status: {
      type: 'api_key_status',
      notNull: true,
      default: 'active',
    },
    last_used_at: {
      type: 'timestamptz',
      default: null,
    },
    expires_at: {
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

  pgm.createIndex('api_keys', 'user_id');
  pgm.createIndex('api_keys', 'domain_id');
  pgm.createIndex('api_keys', 'key_hash');
  pgm.createIndex('api_keys', 'key_prefix');
  pgm.createIndex('api_keys', 'status');
};

exports.down = (pgm) => {
  pgm.dropTable('api_keys');
  pgm.dropType('api_key_status');
};
