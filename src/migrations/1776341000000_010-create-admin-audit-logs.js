/**
 * Migration 010: Create admin_audit_logs table
 * Records all administrative actions for compliance and debugging.
 */

exports.up = (pgm) => {
  pgm.createTable('admin_audit_logs', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    action: {
      type: 'varchar(100)',
      notNull: true,
    },
    admin_ip: {
      type: 'varchar(45)',
      notNull: true,
    },
    target_type: {
      type: 'varchar(50)',
      notNull: true,
    },
    target_id: {
      type: 'uuid',
    },
    details: {
      type: 'jsonb',
      default: '{}',
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('admin_audit_logs', 'action', {
    name: 'idx_admin_audit_logs_action',
  });
  pgm.createIndex('admin_audit_logs', 'target_type', {
    name: 'idx_admin_audit_logs_target_type',
  });
  pgm.createIndex('admin_audit_logs', 'created_at', {
    name: 'idx_admin_audit_logs_created_at',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('admin_audit_logs');
};
