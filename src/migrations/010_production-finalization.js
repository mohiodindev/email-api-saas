/**
 * Migration 010: Production finalization — database improvements
 *
 * 1. D11: Add updated_at column to email_logs with auto-update trigger
 * 2. P7: Add covering indexes for analytics queries (date range + status)
 * 3. Add index on suppression_list for faster lookups during send
 */

exports.up = (pgm) => {
  // D11: Add updated_at column to email_logs
  pgm.addColumns('email_logs', {
    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  // D11: Create trigger function to auto-update updated_at on status changes
  pgm.sql(`
    CREATE OR REPLACE FUNCTION update_email_logs_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  pgm.sql(`
    CREATE TRIGGER trg_email_logs_updated_at
    BEFORE UPDATE ON email_logs
    FOR EACH ROW
    EXECUTE FUNCTION update_email_logs_updated_at();
  `);

  // P7: Covering index for daily analytics queries
  // Use (created_at AT TIME ZONE 'UTC')::date which is immutable for timestamptz
  pgm.sql(`
    CREATE INDEX IF NOT EXISTS idx_email_logs_user_date_status
    ON email_logs (user_id, ((created_at AT TIME ZONE 'UTC')::date), status);
  `);

  // P7: Index for domain stats queries
  pgm.createIndex('email_logs', ['user_id', 'domain_id', 'status'], {
    name: 'idx_email_logs_user_domain_status',
    ifNotExists: true,
  });

  // Index on suppression_list.created_at for retention/cleanup queries
  pgm.createIndex('suppression_list', 'created_at', {
    name: 'idx_suppression_list_created_at',
    ifNotExists: true,
  });
};

exports.down = (pgm) => {
  // Reverse suppression index
  pgm.dropIndex('suppression_list', 'created_at', { name: 'idx_suppression_list_created_at' });

  // Reverse P7 indexes
  pgm.dropIndex('email_logs', ['user_id', 'domain_id', 'status'], { name: 'idx_email_logs_user_domain_status' });
  pgm.sql('DROP INDEX IF EXISTS idx_email_logs_user_date_status;');

  // Reverse D11 trigger
  pgm.sql('DROP TRIGGER IF EXISTS trg_email_logs_updated_at ON email_logs;');
  pgm.sql('DROP FUNCTION IF EXISTS update_email_logs_updated_at();');

  // Reverse D11 column
  pgm.dropColumns('email_logs', ['updated_at']);
};
