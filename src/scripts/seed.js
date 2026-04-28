#!/usr/bin/env node

/**
 * Database Seed Script
 *
 * Inserts default plans into the `plans` table using an UPSERT (ON CONFLICT)
 * so it is safe to run multiple times without duplicating rows.
 *
 * Usage:
 *   node src/scripts/seed.js          — seed all default data
 *   npm run seed                       — via package.json script
 *
 * The script exits with code 0 on success and 1 on failure.
 */

const { Pool } = require('pg');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 5432,
  database: process.env.DB_NAME || 'email_api_saas',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
});

// ─── Default Plans ──────────────────────────────────────────────
// Each plan maps to a tier in the SaaS pricing model.
// Columns: name, display_name, daily_email_limit, monthly_email_limit,
//          rate_limit_per_second, domain_limit, api_key_limit,
//          max_recipients_per_email, log_retention_days
const DEFAULT_PLANS = [
  {
    name: 'free',
    display_name: 'Free',
    daily_email_limit: 100,
    monthly_email_limit: 3000,
    rate_limit_per_second: 1,
    domain_limit: 1,
    api_key_limit: 1,
    max_recipients_per_email: 5,
    log_retention_days: 3,
  },
  {
    name: 'starter',
    display_name: 'Starter',
    daily_email_limit: 5000,
    monthly_email_limit: 50000,
    rate_limit_per_second: 5,
    domain_limit: 3,
    api_key_limit: 5,
    max_recipients_per_email: 50,
    log_retention_days: 14,
  },
  {
    name: 'business',
    display_name: 'Business',
    daily_email_limit: 50000,
    monthly_email_limit: 500000,
    rate_limit_per_second: 20,
    domain_limit: 10,
    api_key_limit: 20,
    max_recipients_per_email: 100,
    log_retention_days: 30,
  },
  {
    name: 'enterprise',
    display_name: 'Enterprise',
    daily_email_limit: 500000,
    monthly_email_limit: 5000000,
    rate_limit_per_second: 100,
    domain_limit: 50,
    api_key_limit: 100,
    max_recipients_per_email: 500,
    log_retention_days: 90,
  },
];

const seedPlans = async (client) => {
  let inserted = 0;
  let updated = 0;

  for (const plan of DEFAULT_PLANS) {
    const result = await client.query(
      `INSERT INTO plans (
        name, display_name, daily_email_limit, monthly_email_limit,
        rate_limit_per_second, domain_limit, api_key_limit,
        max_recipients_per_email, log_retention_days
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (name) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        daily_email_limit = EXCLUDED.daily_email_limit,
        monthly_email_limit = EXCLUDED.monthly_email_limit,
        rate_limit_per_second = EXCLUDED.rate_limit_per_second,
        domain_limit = EXCLUDED.domain_limit,
        api_key_limit = EXCLUDED.api_key_limit,
        max_recipients_per_email = EXCLUDED.max_recipients_per_email,
        log_retention_days = EXCLUDED.log_retention_days,
        updated_at = NOW()
      RETURNING (xmax = 0) AS is_insert`,
      [
        plan.name,
        plan.display_name,
        plan.daily_email_limit,
        plan.monthly_email_limit,
        plan.rate_limit_per_second,
        plan.domain_limit,
        plan.api_key_limit,
        plan.max_recipients_per_email,
        plan.log_retention_days,
      ],
    );

    if (result.rows[0].is_insert) {
      inserted++;
    } else {
      updated++;
    }
  }

  return { inserted, updated };
};

// ─── Main ───────────────────────────────────────────────────────
const main = async () => {
  const client = await pool.connect();
  try {
    console.log('Starting database seed...\n');

    // Plans
    const planResult = await seedPlans(client);
    console.log(`Plans: ${planResult.inserted} inserted, ${planResult.updated} updated`);

    console.log('\nSeed completed successfully.');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
};

main();
