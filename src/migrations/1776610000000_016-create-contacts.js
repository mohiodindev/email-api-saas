/**
 * Migration 016: Contact Lists & Contacts
 *
 * - contact_lists:  Named collections of contacts for bulk/campaign sending.
 * - contacts:       Individual email recipients with metadata and tags.
 * - contact_list_members: Many-to-many join between contacts and lists.
 *
 * Invariants:
 *   - A contact's email is unique per user (same user can't have duplicates).
 *   - Tags are stored as a JSONB array for flexible filtering.
 *   - Contacts can belong to multiple lists.
 *   - Unsubscribed contacts are still stored but flagged.
 */

exports.up = (pgm) => {
  // ── contact_lists (idempotent — tables may already exist from manual creation) ──
  pgm.createTable('contact_lists', {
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
    name: {
      type: 'varchar(255)',
      notNull: true,
    },
    description: {
      type: 'text',
      default: null,
    },
    contact_count: {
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
  }, { ifNotExists: true });

  pgm.createIndex('contact_lists', 'user_id', { ifNotExists: true });
  pgm.sql(`
    DO $$ BEGIN
      ALTER TABLE contact_lists ADD CONSTRAINT uq_contact_lists_user_name UNIQUE (user_id, name);
    EXCEPTION WHEN duplicate_table THEN NULL;
              WHEN duplicate_object THEN NULL;
    END $$;
  `);

  // ── contacts ────────────────────────────────────────────────
  pgm.createTable('contacts', {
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
    email: {
      type: 'citext',
      notNull: true,
    },
    first_name: {
      type: 'varchar(255)',
      default: null,
    },
    last_name: {
      type: 'varchar(255)',
      default: null,
    },
    // Arbitrary key-value metadata (company, phone, address, etc.)
    metadata: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
    },
    // Freeform tags for segmentation: ["vip", "newsletter", "trial"]
    tags: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'[]'::jsonb"),
    },
    is_unsubscribed: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    unsubscribed_at: {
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
  }, { ifNotExists: true });

  pgm.sql(`
    DO $$ BEGIN
      ALTER TABLE contacts ADD CONSTRAINT uq_contacts_user_email UNIQUE (user_id, email);
    EXCEPTION WHEN duplicate_table THEN NULL;
              WHEN duplicate_object THEN NULL;
    END $$;
  `);
  pgm.createIndex('contacts', 'user_id', { ifNotExists: true });
  pgm.createIndex('contacts', 'email', { ifNotExists: true });
  pgm.createIndex('contacts', 'tags', { method: 'gin', ifNotExists: true });
  pgm.createIndex('contacts', 'is_unsubscribed', { ifNotExists: true });

  // ── contact_list_members (many-to-many join) ────────────────
  pgm.createTable('contact_list_members', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    contact_list_id: {
      type: 'uuid',
      notNull: true,
      references: 'contact_lists(id)',
      onDelete: 'CASCADE',
    },
    contact_id: {
      type: 'uuid',
      notNull: true,
      references: 'contacts(id)',
      onDelete: 'CASCADE',
    },
    added_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  }, { ifNotExists: true });

  pgm.sql(`
    DO $$ BEGIN
      ALTER TABLE contact_list_members ADD CONSTRAINT uq_contact_list_members UNIQUE (contact_list_id, contact_id);
    EXCEPTION WHEN duplicate_table THEN NULL;
              WHEN duplicate_object THEN NULL;
    END $$;
  `);
  pgm.createIndex('contact_list_members', 'contact_list_id', { ifNotExists: true });
  pgm.createIndex('contact_list_members', 'contact_id', { ifNotExists: true });
};

exports.down = (pgm) => {
  pgm.dropTable('contact_list_members');
  pgm.dropTable('contacts');
  pgm.dropTable('contact_lists');
};
