/**
 * Admin API Integration Tests
 * Tests admin authentication, user management, and system health.
 *
 * Usage: node tests/admin.test.js
 *
 * Requires:
 *   - API server running
 *   - ADMIN_SECRET set in env
 */

const API_URL = process.env.API_URL || 'http://localhost:3000';
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'admin_secret_change_me_in_production_32chars';

let passed = 0;
let failed = 0;

const test = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
    failed++;
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message || 'Assertion failed');
};

const adminFetch = async (path, options = {}) => {
  const res = await fetch(`${API_URL}/api/v1/admin${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Secret': ADMIN_SECRET,
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
};

const noAuthFetch = async (path) => {
  const res = await fetch(`${API_URL}/api/v1/admin${path}`);
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
};

const wrongAuthFetch = async (path) => {
  const res = await fetch(`${API_URL}/api/v1/admin${path}`, {
    headers: { 'X-Admin-Secret': 'wrong-secret-value' },
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
};

const run = async () => {
  console.log('\n=== Admin API Integration Tests ===\n');

  // ─── Auth Tests ─────────────────────────────────────────────
  console.log('Auth:');

  await test('Rejects request without admin secret', async () => {
    const { status, data } = await noAuthFetch('/system/health');
    assert(status === 401, `Expected 401, got ${status}`);
    assert(data.error.code === 'ADMIN_AUTH_REQUIRED', `Wrong error code: ${data.error.code}`);
  });

  await test('Rejects request with wrong admin secret', async () => {
    const { status, data } = await wrongAuthFetch('/system/health');
    assert(status === 401, `Expected 401, got ${status}`);
    assert(data.error.code === 'ADMIN_AUTH_FAILED', `Wrong error code: ${data.error.code}`);
  });

  await test('Accepts request with correct admin secret', async () => {
    const { status } = await adminFetch('/system/health');
    assert(status === 200 || status === 503, `Expected 200 or 503, got ${status}`);
  });

  // ─── System Health ──────────────────────────────────────────
  console.log('\nSystem Health:');

  await test('Returns health status with all checks', async () => {
    const { data } = await adminFetch('/system/health');
    assert(data.data.checks.database, 'Missing database check');
    assert(data.data.checks.redis, 'Missing redis check');
    assert(data.data.checks.queue, 'Missing queue check');
    assert(data.data.checks.smtp, 'Missing smtp check');
  });

  // ─── Users ──────────────────────────────────────────────────
  console.log('\nUsers:');

  await test('Lists users with pagination', async () => {
    const { status, data } = await adminFetch('/users?limit=10&offset=0');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.users), 'Expected users array');
    assert(typeof data.data.total === 'number', 'Expected total count');
  });

  let testUserId = null;

  await test('Gets user by ID', async () => {
    // First get a user from the list
    const { data: listData } = await adminFetch('/users?limit=1');
    if (listData.data.users.length === 0) {
      console.log('    ⚠ No users found, skipping');
      return;
    }
    testUserId = listData.data.users[0].id;
    const { status, data } = await adminFetch(`/users/${testUserId}`);
    assert(status === 200, `Expected 200, got ${status}`);
    assert(data.data.email, 'Missing email in user details');
    assert(data.data.email_stats !== undefined, 'Missing email_stats');
  });

  await test('Suspend and activate user cycle', async () => {
    if (!testUserId) return;

    // Suspend
    const { status: suspendStatus } = await adminFetch(`/users/${testUserId}/suspend`, {
      method: 'POST',
    });
    // May be 200 (suspended) or 404 (already suspended)
    assert(suspendStatus === 200 || suspendStatus === 404, `Suspend: got ${suspendStatus}`);

    // Activate
    const { status: activateStatus } = await adminFetch(`/users/${testUserId}/activate`, {
      method: 'POST',
    });
    assert(activateStatus === 200 || activateStatus === 404, `Activate: got ${activateStatus}`);
  });

  // ─── Plans ──────────────────────────────────────────────────
  console.log('\nPlans:');

  await test('Lists all plans', async () => {
    const { status, data } = await adminFetch('/plans');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.plans), 'Expected plans array');
    assert(data.data.plans.length > 0, 'Expected at least one plan');
  });

  // ─── Domains ────────────────────────────────────────────────
  console.log('\nDomains:');

  await test('Lists all domains', async () => {
    const { status, data } = await adminFetch('/domains');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.domains), 'Expected domains array');
  });

  // ─── API Keys ───────────────────────────────────────────────
  console.log('\nAPI Keys:');

  await test('Lists all API keys', async () => {
    const { status, data } = await adminFetch('/api-keys');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.apiKeys), 'Expected apiKeys array');
  });

  // ─── Emails ─────────────────────────────────────────────────
  console.log('\nEmails:');

  await test('Lists email logs', async () => {
    const { status, data } = await adminFetch('/emails?limit=5');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.emails), 'Expected emails array');
  });

  // ─── Audit Logs ─────────────────────────────────────────────
  console.log('\nAudit Logs:');

  await test('Lists audit logs', async () => {
    const { status, data } = await adminFetch('/system/audit-logs');
    assert(status === 200, `Expected 200, got ${status}`);
    assert(Array.isArray(data.data.logs), 'Expected logs array');
  });

  // ─── Summary ────────────────────────────────────────────────
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  process.exit(failed > 0 ? 1 : 0);
};

run().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
