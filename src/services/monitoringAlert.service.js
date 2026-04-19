/**
 * Monitoring Alert Service
 *
 * Operator-facing alerting. Posts JSON payloads to a single URL configured
 * via MONITORING_ALERT_URL and signs them with HMAC-SHA256.
 *
 * This is INTENTIONALLY separate from the tenant webhook dispatcher:
 *   - Tenants don't subscribe to infrastructure events (queue backpressure,
 *     worker outages) — those belong to whoever runs the platform.
 *   - No `webhook_events` row is created; monitoring is fire-and-forget
 *     (alerts should still fire even if the DB is the thing that's broken).
 *
 * Signature scheme matches the tenant webhook convention so receivers can
 * share verification code:
 *
 *     X-Alert-Signature  = HMAC-SHA256(secret, "<timestamp>.<rawBody>")
 *     X-Alert-Timestamp  = unix seconds
 */

const crypto = require('crypto');
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { getSharedRedis } = require('../config/redisClient');
const config = require('../config');
const logger = require('../utils/logger');

const COOLDOWN_PREFIX = 'monitoring:alert:';

const isEnabled = () => !!config.monitoring.alertUrl;

const sign = (rawBody, secret, timestamp) =>
  crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

/**
 * Fire-and-forget HTTP POST with a hard timeout.
 * Resolves with { statusCode, body } or rejects on network failure.
 */
const httpPost = (urlStr, body, headers, timeoutMs) =>
  new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (e) {
      return reject(new Error(`Invalid MONITORING_ALERT_URL: ${e.message}`));
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      {
        method: 'POST',
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'User-Agent': 'email-api-saas-monitoring/1.0',
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            body: Buffer.concat(chunks).toString('utf8').slice(0, 1024),
          });
        });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Alert POST timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });

/**
 * Respect the cooldown: return false if the same alert key fired recently.
 * Uses Redis SET NX EX — atomic across all monitoring job processes.
 */
const acquireCooldownSlot = async (alertKey, cooldownMs) => {
  try {
    const client = getSharedRedis();
    const ttlSec = Math.max(1, Math.ceil(cooldownMs / 1000));
    const res = await client.set(
      `${COOLDOWN_PREFIX}${alertKey}`,
      Date.now(),
      'EX',
      ttlSec,
      'NX',
    );
    return res === 'OK';
  } catch (err) {
    // Fail-open — it's better to send a potentially duplicate alert than to
    // drop the first one because Redis was hiccuping.
    logger.debug('Monitoring cooldown Redis error (non-fatal) — allowing alert', {
      alertKey,
      error: err.message,
    });
    return true;
  }
};

/**
 * Fire a monitoring alert.
 *
 * @param {object} opts
 * @param {string} opts.key            Dedupe key (queue + metric)
 * @param {'warning'|'critical'} opts.severity
 * @param {string} opts.metric         'queue_length' | 'failed_jobs' | …
 * @param {string} [opts.queue]
 * @param {number} opts.value
 * @param {number} opts.threshold
 * @param {object} [opts.details]
 */
const fireAlert = async (opts) => {
  if (!isEnabled()) {
    // Structured log so ops can still scrape/alert on the log line itself.
    logger.warn('Monitoring alert (logging only — MONITORING_ALERT_URL unset)', opts);
    return { delivered: false, reason: 'alert_url_not_configured' };
  }

  const got = await acquireCooldownSlot(opts.key, config.monitoring.cooldownMs);
  if (!got) {
    logger.debug('Monitoring alert suppressed by cooldown', {
      key: opts.key,
      cooldownMs: config.monitoring.cooldownMs,
    });
    return { delivered: false, reason: 'cooldown' };
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({
    type: 'monitoring.alert',
    severity: opts.severity || 'warning',
    service: 'email-api-saas',
    host: process.env.HOSTNAME || 'unknown',
    env: config.env,
    metric: opts.metric,
    queue: opts.queue || null,
    value: opts.value,
    threshold: opts.threshold,
    details: opts.details || {},
    emitted_at: new Date().toISOString(),
  });

  const headers = { 'X-Alert-Timestamp': timestamp };
  if (config.monitoring.alertSecret) {
    headers['X-Alert-Signature'] = sign(body, config.monitoring.alertSecret, timestamp);
  }

  try {
    const res = await httpPost(
      config.monitoring.alertUrl,
      body,
      headers,
      config.monitoring.timeoutMs,
    );
    const ok = res.statusCode >= 200 && res.statusCode < 300;
    if (!ok) {
      logger.warn('Monitoring alert delivered with non-2xx response', {
        key: opts.key,
        statusCode: res.statusCode,
      });
    }
    return { delivered: ok, statusCode: res.statusCode };
  } catch (err) {
    logger.warn('Monitoring alert delivery failed', {
      key: opts.key,
      error: err.message,
    });
    return { delivered: false, error: err.message };
  }
};

module.exports = {
  fireAlert,
  isEnabled,
  // Exposed for tests
  sign,
  acquireCooldownSlot,
};
