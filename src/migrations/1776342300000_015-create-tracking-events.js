/**
 * Migration 015: Tracking system (opens + clicks)
 *
 * Table:
 *   tracking_events — one row per open / click, linked back to email_logs.
 *
 * Note: we also add a dedicated `tracking_links` table so each rewritten link
 * gets a stable short id that survives across email resend / rehash scenarios
 * and lets us aggregate clicks per link without touching email body storage.
 */

exports.up = (pgm) => {
  pgm.createType('tracking_event_type', [
    'open',
    'click',
    'unsubscribe',
  ]);

  pgm.createTable('tracking_links', {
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
    url: {
      type: 'text',
      notNull: true,
    },
    // Short slug used in the rewritten URL path /click/<slug>
    slug: {
      type: 'varchar(32)',
      notNull: true,
      unique: true,
    },
    click_count: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('tracking_links', 'email_log_id');
  pgm.createIndex('tracking_links', 'slug', { unique: true });

  pgm.createTable('tracking_events', {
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
    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },
    event_type: {
      type: 'tracking_event_type',
      notNull: true,
    },
    link_id: {
      type: 'uuid',
      references: 'tracking_links(id)',
      onDelete: 'SET NULL',
      default: null,
    },
    ip: {
      type: 'inet',
      default: null,
    },
    user_agent: {
      type: 'text',
      default: null,
    },
    referer: {
      type: 'text',
      default: null,
    },
    occurred_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('tracking_events', 'email_log_id');
  pgm.createIndex('tracking_events', 'user_id');
  pgm.createIndex('tracking_events', 'event_type');
  pgm.createIndex('tracking_events', 'occurred_at');
  pgm.createIndex('tracking_events', ['email_log_id', 'event_type'], {
    name: 'idx_tracking_events_log_type',
  });

  // Also mark the email_logs row on first open so analytics queries are cheap.
  pgm.addColumn('email_logs', {
    first_opened_at: {
      type: 'timestamptz',
      default: null,
    },
    first_clicked_at: {
      type: 'timestamptz',
      default: null,
    },
    open_count: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
    click_count: {
      type: 'integer',
      notNull: true,
      default: 0,
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumn('email_logs', ['first_opened_at', 'first_clicked_at', 'open_count', 'click_count']);
  pgm.dropTable('tracking_events');
  pgm.dropTable('tracking_links');
  pgm.dropType('tracking_event_type');
};
