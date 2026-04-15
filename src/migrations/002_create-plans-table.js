/**
 * Migration: Create plans table with seed data
 */

exports.up = (pgm) => {
  pgm.createTable('plans', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('uuid_generate_v4()'),
    },
    name: {
      type: 'varchar(50)',
      notNull: true,
      unique: true,
    },
    display_name: {
      type: 'varchar(100)',
      notNull: true,
    },
    daily_email_limit: {
      type: 'integer',
      notNull: true,
    },
    monthly_email_limit: {
      type: 'integer',
      notNull: true,
    },
    rate_limit_per_second: {
      type: 'integer',
      notNull: true,
    },
    domain_limit: {
      type: 'integer',
      notNull: true,
    },
    api_key_limit: {
      type: 'integer',
      notNull: true,
    },
    max_recipients_per_email: {
      type: 'integer',
      notNull: true,
    },
    log_retention_days: {
      type: 'integer',
      notNull: true,
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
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

  pgm.createIndex('plans', 'name');

  // Seed default plans
  pgm.sql(`
    INSERT INTO plans (name, display_name, daily_email_limit, monthly_email_limit, rate_limit_per_second, domain_limit, api_key_limit, max_recipients_per_email, log_retention_days)
    VALUES
      ('trial',  'Trial',    100,    1000,   1,  1,  1,  5,   7),
      ('basic',  'Basic',   5000,  50000,   5,  5,  5,  50,  30),
      ('pro',    'Pro',    50000, 500000,  20, 20, 20, 100,  90);
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('plans');
};
