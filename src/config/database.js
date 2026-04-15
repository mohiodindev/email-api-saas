/**
 * Database configuration
 * PostgreSQL connection setup using pg pool
 * To be implemented in Phase 2
 */

const config = require('./index');

const dbConfig = {
  host: config.db.host,
  port: config.db.port,
  database: config.db.name,
  user: config.db.user,
  password: config.db.password,
  min: config.db.pool.min,
  max: config.db.pool.max,
};

module.exports = dbConfig;
