/**
 * Migration: Create user_plans table
 * Tracks user's current plan and usage counters
 */

exports.up = (pgm) => {
  pgm.createTable('user_plans', {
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
      unique: true,
    },
    plan_id: {
      type: 'uuid',
      notNull: true,
      references: 'plans(id)',
      onDelete: 'RESTRICT',
    },
    daily_emails_sent: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    monthly_emails_sent: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    daily_counter_reset_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
    monthly_counter_reset_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
    plan_started_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
    plan_expires_at: {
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

  pgm.createIndex('user_plans', 'user_id');
  pgm.createIndex('user_plans', 'plan_id');
  pgm.createIndex('user_plans', 'daily_counter_reset_at');
  pgm.createIndex('user_plans', 'monthly_counter_reset_at');
};

exports.down = (pgm) => {
  pgm.dropTable('user_plans');
};
