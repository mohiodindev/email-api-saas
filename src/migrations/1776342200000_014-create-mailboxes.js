/**
 * Migration 014: Mailbox core
 *
 * - mailboxes:          Authenticated mailboxes hosted under a verified domain.
 * - mailbox_messages:   Messages stored per mailbox (inbound + sent snapshots).
 *
 * Invariants:
 *   - `email` is globally unique and validated at the application layer
 *     to match `<local>@<domain_name>` of the referenced domain.
 *   - A trigger rejects inserts/updates if the referenced domain is not
 *     verified (is_verified = true). This is a defence-in-depth guard in
 *     addition to the application-level check in mailboxService.js.
 *   - `password_hash` stores a bcrypt hash (cost 12) — never cleartext.
 *
 * Also extends email_logs with mailbox_id so sends originating from a
 * mailbox identity can be attributed.
 */

exports.up = (pgm) => {
  pgm.createType('mailbox_message_folder', [
    'inbox',
    'sent',
    'drafts',
    'trash',
    'spam',
  ]);

  pgm.createType('mailbox_message_status', [
    'received',
    'read',
    'sent',
    'queued',
    'failed',
    'draft',
  ]);

  pgm.createTable('mailboxes', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    domain_id: {
      type: 'uuid',
      notNull: true,
      references: 'domains(id)',
      onDelete: 'CASCADE',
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
      unique: true,
    },
    password_hash: {
      type: 'text',
      notNull: true,
    },
    display_name: {
      type: 'varchar(255)',
      default: null,
    },
    quota_mb: {
      type: 'integer',
      notNull: true,
      default: 1024,
      check: 'quota_mb > 0 AND quota_mb <= 102400',
    },
    used_bytes: {
      type: 'bigint',
      notNull: true,
      default: 0,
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

  pgm.createIndex('mailboxes', 'domain_id');
  pgm.createIndex('mailboxes', 'user_id');
  pgm.createIndex('mailboxes', 'is_active');
  pgm.createIndex('mailboxes', 'email', {
    name: 'idx_mailboxes_email_lower',
    unique: true,
  });

  // ── Defence-in-depth trigger: reject mailbox if its domain isn't verified.
  pgm.sql(`
    CREATE OR REPLACE FUNCTION enforce_mailbox_domain_verified()
    RETURNS TRIGGER AS $$
    DECLARE
      dom_verified BOOLEAN;
      dom_name TEXT;
    BEGIN
      SELECT is_verified, domain_name INTO dom_verified, dom_name
      FROM domains WHERE id = NEW.domain_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Mailbox references unknown domain: %', NEW.domain_id
          USING ERRCODE = '23514';
      END IF;

      IF dom_verified IS NOT TRUE THEN
        RAISE EXCEPTION 'Cannot create/update mailbox on unverified domain: %', dom_name
          USING ERRCODE = '23514';
      END IF;

      -- Email local-part@domain_name consistency check
      IF lower(split_part(NEW.email, '@', 2)) <> lower(dom_name) THEN
        RAISE EXCEPTION 'Mailbox email % does not match domain %', NEW.email, dom_name
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  pgm.sql(`
    CREATE TRIGGER trg_mailboxes_enforce_verified_domain
    BEFORE INSERT OR UPDATE OF domain_id, email ON mailboxes
    FOR EACH ROW EXECUTE FUNCTION enforce_mailbox_domain_verified();
  `);

  // ── mailbox_messages ───────────────────────────────────────
  pgm.createTable('mailbox_messages', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    mailbox_id: {
      type: 'uuid',
      notNull: true,
      references: 'mailboxes(id)',
      onDelete: 'CASCADE',
    },
    // Optional link to the outbound email_logs row when this message was sent
    // via the API. NULL for inbound messages.
    email_log_id: {
      type: 'uuid',
      references: 'email_logs(id)',
      onDelete: 'SET NULL',
      default: null,
    },
    message_id: {
      type: 'varchar(998)',
      default: null,
    },
    folder: {
      type: 'mailbox_message_folder',
      notNull: true,
      default: pgm.func("'inbox'"),
    },
    status: {
      type: 'mailbox_message_status',
      notNull: true,
      default: pgm.func("'received'"),
    },
    subject: {
      type: 'text',
      default: null,
    },
    body_text: {
      type: 'text',
      default: null,
    },
    body_html: {
      type: 'text',
      default: null,
    },
    from_email: {
      type: 'varchar(255)',
      notNull: true,
    },
    to_email: {
      type: 'text',
      notNull: true, // comma-separated for multi-recipient
    },
    cc_email: {
      type: 'text',
      default: null,
    },
    reply_to: {
      type: 'varchar(255)',
      default: null,
    },
    raw_headers: {
      type: 'jsonb',
      default: null,
    },
    attachments: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'[]'::jsonb"),
    },
    size_bytes: {
      type: 'bigint',
      notNull: true,
      default: 0,
    },
    is_read: {
      type: 'boolean',
      notNull: true,
      default: false,
    },
    received_at: {
      type: 'timestamptz',
      default: null,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('mailbox_messages', 'mailbox_id');
  pgm.createIndex('mailbox_messages', 'folder');
  pgm.createIndex('mailbox_messages', 'status');
  pgm.createIndex('mailbox_messages', 'created_at');
  pgm.createIndex('mailbox_messages', ['mailbox_id', 'folder', 'created_at'], {
    name: 'idx_mbx_msgs_mailbox_folder_created',
  });
  pgm.createIndex('mailbox_messages', ['mailbox_id', 'is_read'], {
    name: 'idx_mbx_msgs_mailbox_is_read',
  });
  pgm.createIndex('mailbox_messages', 'message_id');

  // ── email_logs.mailbox_id so sends from mailbox identities can be traced
  pgm.addColumn('email_logs', {
    mailbox_id: {
      type: 'uuid',
      references: 'mailboxes(id)',
      onDelete: 'SET NULL',
      default: null,
    },
  });
  pgm.createIndex('email_logs', 'mailbox_id');
};

exports.down = (pgm) => {
  pgm.dropIndex('email_logs', 'mailbox_id');
  pgm.dropColumn('email_logs', 'mailbox_id');
  pgm.dropTable('mailbox_messages');
  pgm.sql('DROP TRIGGER IF EXISTS trg_mailboxes_enforce_verified_domain ON mailboxes');
  pgm.sql('DROP FUNCTION IF EXISTS enforce_mailbox_domain_verified()');
  pgm.dropTable('mailboxes');
  pgm.dropType('mailbox_message_status');
  pgm.dropType('mailbox_message_folder');
};
