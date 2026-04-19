/**
 * Migration 017: Organizations & Team Members
 *
 * - organizations:    Multi-tenant org container.
 * - org_members:      Users → org membership with roles.
 * - org_invitations:  Pending invites (token-based).
 *
 * Roles: owner, admin, developer, viewer
 *   owner     — full control, can delete org
 *   admin     — manage members, domains, keys
 *   developer — send email, view logs, manage own keys
 *   viewer    — read-only access to logs and analytics
 */

exports.up = (pgm) => {
  pgm.createType('org_role', ['owner', 'admin', 'developer', 'viewer']);

  pgm.createTable('organizations', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    name: {
      type: 'varchar(255)',
      notNull: true,
    },
    slug: {
      type: 'varchar(100)',
      notNull: true,
      unique: true,
    },
    owner_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    is_active: {
      type: 'boolean',
      notNull: true,
      default: true,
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

  pgm.createIndex('organizations', 'owner_id');
  pgm.createIndex('organizations', 'slug', { unique: true });

  pgm.createTable('org_members', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    org_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    role: {
      type: 'org_role',
      notNull: true,
      default: pgm.func("'viewer'"),
    },
    joined_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('org_members', 'org_id');
  pgm.createIndex('org_members', 'user_id');
  pgm.createIndex('org_members', ['org_id', 'user_id'], {
    unique: true,
    name: 'uq_org_members_org_user',
  });

  pgm.createTable('org_invitations', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    org_id: {
      type: 'uuid',
      notNull: true,
      references: 'organizations(id)',
      onDelete: 'CASCADE',
    },
    email: {
      type: 'citext',
      notNull: true,
    },
    role: {
      type: 'org_role',
      notNull: true,
      default: pgm.func("'viewer'"),
    },
    token: {
      type: 'varchar(128)',
      notNull: true,
      unique: true,
    },
    invited_by: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    expires_at: {
      type: 'timestamptz',
      notNull: true,
    },
    accepted_at: {
      type: 'timestamptz',
      default: null,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('org_invitations', 'org_id');
  pgm.createIndex('org_invitations', 'email');
  pgm.createIndex('org_invitations', 'token', { unique: true });
  pgm.createIndex('org_invitations', ['org_id', 'email'], {
    name: 'idx_org_invitations_org_email',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('org_invitations');
  pgm.dropTable('org_members');
  pgm.dropTable('organizations');
  pgm.dropType('org_role');
};
