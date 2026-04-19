/**
 * Migration 011: Create admin_users table + enhance admin_audit_logs
 */

const bcrypt = require('bcryptjs');

exports.up = async (pgm) => {
  // 1. Create admin_users table
  pgm.createTable('admin_users', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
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
    role: {
      type: 'varchar(20)',
      notNull: true,
      default: pgm.func("'viewer'"),
      check: "role IN ('super_admin', 'support', 'viewer')",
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

  pgm.createIndex('admin_users', 'email', { name: 'idx_admin_users_email' });

  // 2. Enhance admin_audit_logs with admin identity columns
  pgm.addColumn('admin_audit_logs', {
    admin_user_id: {
      type: 'uuid',
      default: null,
      references: '"admin_users"',
      onDelete: 'SET NULL',
    },
    auth_method: {
      type: 'varchar(10)',
      notNull: true,
      default: pgm.func("'secret'"),
    },
  });

  // 3. Seed default super_admin from env vars (or fallback)
  const email = process.env.ADMIN_DEFAULT_EMAIL || 'admin@emailapi.local';
  const password = process.env.ADMIN_DEFAULT_PASSWORD || 'AdminPass123!@#';
  const hash = await bcrypt.hash(password, 12);

  pgm.sql(
    `INSERT INTO admin_users (email, password_hash, role)
     VALUES ('${email}', '${hash}', 'super_admin')
     ON CONFLICT (email) DO NOTHING`,
  );
};

exports.down = (pgm) => {
  pgm.dropColumn('admin_audit_logs', ['admin_user_id', 'auth_method']);
  pgm.dropTable('admin_users');
};
