/**
 * Migration 019: Billing & Usage Metering
 *
 * - billing_customers:   Stripe customer mapping per user.
 * - subscriptions:       Active subscription records.
 * - invoices:            Invoice history.
 * - usage_records:       Daily usage snapshots for metering.
 */

exports.up = (pgm) => {
  pgm.createType('subscription_status', [
    'active', 'past_due', 'canceled', 'trialing', 'paused', 'incomplete',
  ]);

  pgm.createTable('billing_customers', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      unique: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    stripe_customer_id: {
      type: 'varchar(255)',
      notNull: true,
      unique: true,
    },
    metadata: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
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

  pgm.createIndex('billing_customers', 'user_id', { unique: true });
  pgm.createIndex('billing_customers', 'stripe_customer_id', { unique: true });

  pgm.createTable('subscriptions', {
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
    billing_customer_id: {
      type: 'uuid',
      notNull: true,
      references: 'billing_customers(id)',
      onDelete: 'CASCADE',
    },
    stripe_subscription_id: {
      type: 'varchar(255)',
      notNull: true,
      unique: true,
    },
    stripe_price_id: {
      type: 'varchar(255)',
      notNull: true,
    },
    plan_id: {
      type: 'uuid',
      default: null,
      references: 'plans(id)',
      onDelete: 'SET NULL',
    },
    status: {
      type: 'subscription_status',
      notNull: true,
      default: pgm.func("'incomplete'"),
    },
    current_period_start: {
      type: 'timestamptz',
      default: null,
    },
    current_period_end: {
      type: 'timestamptz',
      default: null,
    },
    cancel_at: {
      type: 'timestamptz',
      default: null,
    },
    canceled_at: {
      type: 'timestamptz',
      default: null,
    },
    metadata: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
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

  pgm.createIndex('subscriptions', 'user_id');
  pgm.createIndex('subscriptions', 'stripe_subscription_id', { unique: true });
  pgm.createIndex('subscriptions', 'status');

  pgm.createTable('invoices', {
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
    stripe_invoice_id: {
      type: 'varchar(255)',
      notNull: true,
      unique: true,
    },
    subscription_id: {
      type: 'uuid',
      default: null,
      references: 'subscriptions(id)',
      onDelete: 'SET NULL',
    },
    amount_due: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    amount_paid: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    currency: {
      type: 'varchar(3)',
      notNull: true,
      default: "'usd'",
    },
    status: {
      type: 'varchar(50)',
      notNull: true,
      default: "'draft'",
    },
    hosted_invoice_url: {
      type: 'text',
      default: null,
    },
    pdf_url: {
      type: 'text',
      default: null,
    },
    period_start: {
      type: 'timestamptz',
      default: null,
    },
    period_end: {
      type: 'timestamptz',
      default: null,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('invoices', 'user_id');
  pgm.createIndex('invoices', 'stripe_invoice_id', { unique: true });

  pgm.createTable('usage_records', {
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
    date: {
      type: 'date',
      notNull: true,
    },
    emails_sent: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    emails_delivered: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    emails_bounced: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    emails_opened: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    emails_clicked: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    api_calls: {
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

  pgm.createIndex('usage_records', ['user_id', 'date'], {
    unique: true,
    name: 'uq_usage_records_user_date',
  });
  pgm.createIndex('usage_records', 'date');
};

exports.down = (pgm) => {
  pgm.dropTable('usage_records');
  pgm.dropTable('invoices');
  pgm.dropTable('subscriptions');
  pgm.dropTable('billing_customers');
  pgm.dropType('subscription_status');
};
