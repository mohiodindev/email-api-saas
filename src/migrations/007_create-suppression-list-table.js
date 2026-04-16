/**
 * Migration: Create suppression_list table
 * Stores email addresses that should not receive emails (bounces, complaints, manual blocks)
 */

exports.up = (pgm) => {
  pgm.createType('suppression_reason', ['bounce', 'complaint', 'manual', 'unsubscribe']);

  pgm.createTable('suppression_list', {
    id: {
      type: 'uuid',
      primaryKey: true,
      default: pgm.func('gen_random_uuid()'),
    },
    email: {
      type: 'citext',
      notNull: true,
    },
    reason: {
      type: 'suppression_reason',
      notNull: true,
      default: 'manual',
    },
    source: {
      type: 'varchar(255)',
      comment: 'Where this suppression came from (webhook, admin, etc.)',
    },
    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  // Unique constraint on email to prevent duplicates
  pgm.addConstraint('suppression_list', 'suppression_list_email_unique', {
    unique: 'email',
  });

  // Index for fast lookups
  pgm.createIndex('suppression_list', 'email');
};

exports.down = (pgm) => {
  pgm.dropTable('suppression_list');
  pgm.dropType('suppression_reason');
};
