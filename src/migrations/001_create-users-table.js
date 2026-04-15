/**
 * Migration: Create users table
 */

exports.up = (pgm) => {
  pgm.createExtension('uuid-ossp', { ifNotExists: true });
  pgm.createExtension('citext', { ifNotExists: true });

  pgm.createTable('users', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('uuid_generate_v4()'),
    },
    name: {
      type: 'varchar(255)',
      notNull: true,
    },
    email: {
      type: 'citext',
      notNull: true,
      unique: true,
    },
    password_hash: {
      type: 'varchar(255)',
      notNull: true,
    },
    email_verified: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    email_verification_token: {
      type: 'varchar(255)',
      default: null,
    },
    email_verification_expires: {
      type: 'timestamptz',
      default: null,
    },
    password_reset_token: {
      type: 'varchar(255)',
      default: null,
    },
    password_reset_expires: {
      type: 'timestamptz',
      default: null,
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
    },
    last_login_at: {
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

  pgm.createIndex('users', 'email');
  pgm.createIndex('users', 'email_verification_token');
  pgm.createIndex('users', 'password_reset_token');
};

exports.down = (pgm) => {
  pgm.dropTable('users');
};
