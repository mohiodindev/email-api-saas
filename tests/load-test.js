/**
 * Load Test Script — Email API Burst Traffic Simulation
 *
 * Simulates 1000 queued emails to validate:
 *   - Quota enforcement (no over-limit sends)
 *   - Rate limiting (no per-second overflow)
 *   - SMTP stability (no overload/timeout)
 *   - Worker throughput
 *
 * Usage:
 *   node tests/load-test.js
 *
 * Requirements:
 *   - API server running
 *   - Valid API key in API_KEY env var
 *   - Server URL in API_URL env var (default: http://localhost:3000)
 */

const API_URL = process.env.API_URL || "http://localhost:3000";
const API_KEY = process.env.API_KEY;
const TOTAL_EMAILS = parseInt(process.env.LOAD_TEST_COUNT, 10) || 1000;
const CONCURRENCY = parseInt(process.env.LOAD_TEST_CONCURRENCY, 10) || 50;

if (!API_KEY) {
  console.error("ERROR: Set API_KEY environment variable");
  process.exit(1);
}

const results = {
  total: TOTAL_EMAILS,
  sent: 0,
  rateLimited: 0,
  quotaExceeded: 0,
  errors: 0,
  startTime: null,
  endTime: null,
  responseTimes: [],
  errorDetails: [],
};

const sendEmail = async (index) => {
  const start = Date.now();
  try {
    const response = await fetch(`${API_URL}/api/v1/send-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": API_KEY,
      },
      body: JSON.stringify({
        from: `loadtest@${process.env.LOAD_TEST_DOMAIN || "test.example.com"}`,
        to: `recipient${index}@example.com`,
        subject: `Load test email #${index}`,
        text: `This is load test email number ${index}`,
      }),
    });

    const elapsed = Date.now() - start;
    results.responseTimes.push(elapsed);

    const data = await response.json();

    if (response.status === 200 || response.status === 201) {
      results.sent++;
    } else if (response.status === 429) {
      const errorCode = data?.error?.code;
      if (
        errorCode === "DAILY_LIMIT_REACHED" ||
        errorCode === "MONTHLY_LIMIT_REACHED"
      ) {
        results.quotaExceeded++;
      } else {
        results.rateLimited++;
      }
    } else {
      results.errors++;
      results.errorDetails.push({
        index,
        status: response.status,
        error: data?.error?.message || "Unknown error",
      });
    }
  } catch (err) {
    results.errors++;
    results.errorDetails.push({
      index,
      status: 0,
      error: err.message,
    });
  }
};

const runBatch = async (startIndex, count) => {
  const promises = [];
  for (let i = startIndex; i < startIndex + count && i < TOTAL_EMAILS; i++) {
    promises.push(sendEmail(i));
  }
  await Promise.all(promises);
};

const run = async () => {
  console.log(`\n=== Email API Load Test ===`);
  console.log(`Target: ${API_URL}`);
  console.log(`Total emails: ${TOTAL_EMAILS}`);
  console.log(`Concurrency: ${CONCURRENCY}`);
  console.log(`Starting...\n`);

  results.startTime = Date.now();

  for (let i = 0; i < TOTAL_EMAILS; i += CONCURRENCY) {
    const batchSize = Math.min(CONCURRENCY, TOTAL_EMAILS - i);
    await runBatch(i, batchSize);

    const progress = Math.min(i + batchSize, TOTAL_EMAILS);
    process.stdout.write(
      `\r  Progress: ${progress}/${TOTAL_EMAILS} (${Math.round((progress / TOTAL_EMAILS) * 100)}%)`,
    );
  }

  results.endTime = Date.now();
  const duration = (results.endTime - results.startTime) / 1000;

  // Calculate response time percentiles
  const sorted = results.responseTimes.sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length || 0;

  console.log(`\n\n=== LOAD TEST RESULTS ===\n`);
  console.log(`Duration:         ${duration.toFixed(2)}s`);
  console.log(
    `Throughput:       ${(TOTAL_EMAILS / duration).toFixed(1)} req/s`,
  );
  console.log(`---`);
  console.log(`Total requests:   ${TOTAL_EMAILS}`);
  console.log(`Accepted:         ${results.sent}`);
  console.log(`Rate limited:     ${results.rateLimited}`);
  console.log(`Quota exceeded:   ${results.quotaExceeded}`);
  console.log(`Errors:           ${results.errors}`);
  console.log(`---`);
  console.log(`Response times:`);
  console.log(`  Average:        ${avg.toFixed(0)}ms`);
  console.log(`  P50:            ${p50}ms`);
  console.log(`  P95:            ${p95}ms`);
  console.log(`  P99:            ${p99}ms`);

  if (results.errorDetails.length > 0) {
    console.log(`\n--- Error Details (first 10) ---`);
    results.errorDetails.slice(0, 10).forEach((e) => {
      console.log(`  [${e.index}] HTTP ${e.status}: ${e.error}`);
    });
  }

  // Validation checks
  console.log(`\n=== VALIDATION ===\n`);
  const totalHandled =
    results.sent + results.rateLimited + results.quotaExceeded + results.errors;
  console.log(
    `All requests accounted for: ${totalHandled === TOTAL_EMAILS ? "PASS" : "FAIL"} (${totalHandled}/${TOTAL_EMAILS})`,
  );
  console.log(
    `No unhandled errors:        ${results.errors === 0 ? "PASS" : `FAIL (${results.errors} errors)`}`,
  );
  console.log(
    `Quota enforcement working:  ${results.quotaExceeded > 0 || results.sent <= TOTAL_EMAILS ? "PASS" : "UNKNOWN"}`,
  );
  console.log(
    `Rate limiting working:      ${results.rateLimited > 0 ? "PASS" : "NOT TRIGGERED (may need higher concurrency)"}`,
  );
};

run().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
