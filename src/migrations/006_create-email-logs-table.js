/**
 * Migration: Create email_logs table
 * Tracks all email sending attempts and their status
 */

exports.up = (pgm) => {
  pgm.createType('email_status', [
    'queued',
    'sent',
    'delivered',
    'bounced',
    'failed',
  ]);

  pgm.createTable('email_logs', {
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
    api_key_id: {
      type: 'uuid',
      references: 'api_keys(id)',
      onDelete: 'SET NULL',
      default: null,
    },
    from_email: {
      type: 'varchar(255)',
      notNull: true,
    },
    to_email: {
      type: 'varchar(255)',
      notNull: true,
    },
    subject: {
      type: 'varchar(998)',
      notNull: true,
    },
    status: {
      type: 'email_status',
      notNull: true,
      default: 'queued',
    },
    smtp_response: {
      type: 'text',
      default: null,
    },
    error_message: {
      type: 'text',
      default: null,
    },
    message_id: {
      type: 'varchar(255)',
      default: null,
    },
    sent_at: {
      type: 'timestamptz',
      default: null,
    },
    delivered_at: {
      type: 'timestamptz',
      default: null,
    },
    bounced_at: {
      type: 'timestamptz',
      default: null,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('email_logs', 'user_id');
  pgm.createIndex('email_logs', 'domain_id');
  pgm.createIndex('email_logs', 'api_key_id');
  pgm.createIndex('email_logs', 'status');
  pgm.createIndex('email_logs', 'from_email');
  pgm.createIndex('email_logs', 'to_email');
  pgm.createIndex('email_logs', 'created_at');
  pgm.createIndex('email_logs', ['user_id', 'status']);
  pgm.createIndex('email_logs', ['user_id', 'created_at']);
};

exports.down = (pgm) => {
  pgm.dropTable('email_logs');
  pgm.dropType('email_status');
};
