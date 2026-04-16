/**
 * Migration 009: Audit fixes — database improvements
 *
 * 1. D5: Remove dead counter columns from user_plans (daily_emails_sent, monthly_emails_sent)
 * 2. D6: Add composite index on domains (user_id, is_active)
 * 3. D7: Allow re-add of deactivated domains via partial unique index
 * 4. FK: Change CASCADE DELETE on email_logs to SET NULL for api_key_id
 * 5. D1/D2: Add index on email_logs(created_at) for retention cleanup
 * 6. D3: Create email_recipients junction table for per-recipient tracking
 * 7. Add index on email_logs(user_id, status) for analytics queries
 */

exports.up = (pgm) => {
  // D5: Remove dead counter columns from user_plans
  // These columns are never updated — quota enforcement uses Redis counters
  pgm.dropColumns('user_plans', ['daily_emails_sent', 'monthly_emails_sent']);

  // D6: Add composite index on domains for common query pattern
  pgm.createIndex('domains', ['user_id', 'is_active'], {
    name: 'idx_domains_user_active',
    ifNotExists: true,
  });

  // D7: Replace unique index to allow re-adding deactivated domains
  // Drop the old unique constraint and create a partial unique index
  pgm.dropConstraint('domains', 'domains_domain_name_key', { ifExists: true });
  pgm.createIndex('domains', 'domain_name', {
    name: 'idx_domains_domain_name_active_unique',
    unique: true,
    where: 'is_active = true',
  });

  // FK: Change CASCADE DELETE on email_logs.api_key_id to SET NULL
  // Prevents losing email history when an API key is revoked/deleted
  pgm.dropConstraint('email_logs', 'email_logs_api_key_id_fkey', { ifExists: true });
  pgm.addConstraint('email_logs', 'email_logs_api_key_id_fkey', {
    foreignKeys: {
      columns: 'api_key_id',
      references: 'api_keys(id)',
      onDelete: 'SET NULL',
    },
  });

  // D1/D2: Add index on email_logs(created_at) for retention cleanup queries
  pgm.createIndex('email_logs', 'created_at', {
    name: 'idx_email_logs_created_at',
    ifNotExists: true,
  });

  // Add composite index for analytics queries
  pgm.createIndex('email_logs', ['user_id', 'status'], {
    name: 'idx_email_logs_user_status',
    ifNotExists: true,
  });

  // D3: Create email_recipients junction table for per-recipient tracking
  pgm.createTable('email_recipients', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    email_log_id: {
      type: 'uuid',
      notNull: true,
      references: 'email_logs(id)',
      onDelete: 'CASCADE',
    },
    email: {
      type: 'varchar(255)',
      notNull: true,
    },
    status: {
      type: 'varchar(20)',
      notNull: true,
      default: 'queued',
    },
    delivered_at: { type: 'timestamptz' },
    bounced_at: { type: 'timestamptz' },
    error_message: { type: 'text' },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('email_recipients', 'email_log_id', {
    name: 'idx_email_recipients_log_id',
  });
  pgm.createIndex('email_recipients', 'email', {
    name: 'idx_email_recipients_email',
  });
};

exports.down = (pgm) => {
  // Reverse D3
  pgm.dropTable('email_recipients');

  // Reverse analytics index
  pgm.dropIndex('email_logs', ['user_id', 'status'], { name: 'idx_email_logs_user_status' });

  // Reverse D1/D2
  pgm.dropIndex('email_logs', 'created_at', { name: 'idx_email_logs_created_at' });

  // Reverse FK
  pgm.dropConstraint('email_logs', 'email_logs_api_key_id_fkey', { ifExists: true });
  pgm.addConstraint('email_logs', 'email_logs_api_key_id_fkey', {
    foreignKeys: {
      columns: 'api_key_id',
      references: 'api_keys(id)',
      onDelete: 'CASCADE',
    },
  });

  // Reverse D7
  pgm.dropIndex('domains', 'domain_name', { name: 'idx_domains_domain_name_active_unique' });
  pgm.addConstraint('domains', 'domains_domain_name_key', {
    unique: 'domain_name',
  });

  // Reverse D6
  pgm.dropIndex('domains', ['user_id', 'is_active'], { name: 'idx_domains_user_active' });

  // Reverse D5
  pgm.addColumns('user_plans', {
    daily_emails_sent: { type: 'integer', notNull: true, default: 0 },
    monthly_emails_sent: { type: 'integer', notNull: true, default: 0 },
  });
};
