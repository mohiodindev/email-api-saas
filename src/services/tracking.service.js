/**
 * Tracking Service
 *
 * - injectTracking({ emailLogId, html, text })
 *     Rewrites HTML (and optionally text) to add an open-tracking pixel and
 *     replace every `href` with a short /click/<slug> URL backed by a
 *     tracking_links row.
 *
 * - buildPixelUrl(emailLogId)
 *     Returns the tracking-pixel URL without rewriting a body (used by the
 *     open-tracking endpoint and for tests).
 *
 * - recordOpen / recordClick / resolveClick
 *     Used by the Express endpoints in src/routes/tracking.js.
 *
 * Notes on disabling:
 *   - Set `TRACKING_ENABLED=false` to globally skip injection.
 *   - A body is only rewritten if it already contains a <body> tag (HTML)
 *     or explicit links (text). Tracking is best-effort — parse failures
 *     never break the send.
 */

const crypto = require('crypto');
const htmlparser2 = require('htmlparser2');
const config = require('../config');
const trackingRepository = require('../repositories/trackingRepository');
const webhookDispatcher = require('./webhookDispatcher.service');
const logger = require('../utils/logger');

const TRACKING_ENABLED = process.env.TRACKING_ENABLED !== 'false';
const BASE_URL = (process.env.TRACKING_BASE_URL || config.unsubscribe.baseUrl || '').replace(/\/+$/, '');
// Skip rewriting hrefs that match these — unsubscribe links must stay untouched.
const LINK_SKIP_PATTERNS = [
  /\/unsubscribe\//i,
  /^mailto:/i,
  /^tel:/i,
  /^#/, // anchors
  /^javascript:/i,
];

const HREF_REGEX = /<a\b([^>]*?)\shref\s*=\s*(["'])([^"']+)\2([^>]*)>/gi;
const BODY_END_REGEX = /<\/body\s*>/i;

// HTML5 void elements — these never have a closing tag, so they must NOT
// be counted against the open-tag stack during validation.
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/**
 * Structural HTML validator built on htmlparser2.
 *
 * Streams the document through htmlparser2 and tracks the open-tag stack:
 *   - onopentag → push the name (unless void)
 *   - onclosetag → pop until the matching name is found; if no match,
 *                  count as a mismatch. Anything still above the match is
 *                  implicitly closed (HTML5 parsing behaviour).
 *
 * Returns { valid, depth, mismatches, unclosed } where:
 *   valid       = depth === 0 && mismatches === 0
 *   depth       = number of unclosed tags at EOF (0 = balanced)
 *   mismatches  = close tags with no matching open tag
 *   unclosed    = the actual unclosed tag names (for logging)
 *
 * htmlparser2 never throws on malformed input, so this function is safe
 * to call on anything — the worst case is { valid:false, depth:N, … }.
 */
const validateHtmlStructure = (html) => {
  if (typeof html !== 'string' || html.length === 0) {
    return { valid: true, depth: 0, mismatches: 0, unclosed: [] };
  }

  const stack = [];
  let mismatches = 0;

  const parser = new htmlparser2.Parser(
    {
      onopentag(name) {
        if (!VOID_ELEMENTS.has(name)) {
          stack.push(name);
        }
      },
      onclosetag(name) {
        if (VOID_ELEMENTS.has(name)) {return;}
        const idx = stack.lastIndexOf(name);
        if (idx === -1) {
          // Stray closing tag with no matching open tag.
          mismatches += 1;
        } else {
          // Pop the match AND everything above it (implicit close — this is
          // how browsers handle <b><i></b> etc.).
          stack.splice(idx);
        }
      },
    },
    {
      lowerCaseTags: true,
      decodeEntities: false,
      recognizeSelfClosing: true,
    },
  );

  parser.write(html);
  parser.end();

  return {
    valid: stack.length === 0 && mismatches === 0,
    depth: stack.length,
    mismatches,
    unclosed: [...stack],
  };
};

const shouldSkip = (url) => LINK_SKIP_PATTERNS.some((rx) => rx.test(url));

const shortSlug = () =>
  // 12 url-safe base64 chars (≈72 bits of entropy). Uniqueness-enforced by DB.
  crypto.randomBytes(9).toString('base64url').replace(/[=_]/g, '').slice(0, 12);

const buildPixelUrl = (emailLogId) =>
  `${BASE_URL}/api/v1/t/open/${emailLogId}.gif`;

const buildClickUrl = (slug) =>
  `${BASE_URL}/api/v1/t/click/${slug}`;

/**
 * Rewrite `html` + `text` in-place semantically:
 *   - Replace each outbound <a href="…"> with href="<clickUrl>"
 *   - Append <img src="<pixelUrl>" …/> before </body> (or at the end)
 *
 * Persists one tracking_links row per unique URL per email.
 */
const injectTracking = async ({ emailLogId, html, text }) => {
  if (!TRACKING_ENABLED || !emailLogId || !BASE_URL) {
    return { html, text };
  }

  let rewrittenHtml = html;
  const textLinks = [];

  try {
    if (html && typeof html === 'string') {
      const matches = [];
      let match;
      HREF_REGEX.lastIndex = 0;
      while ((match = HREF_REGEX.exec(html)) !== null) {
        matches.push({
          raw: match[0],
          before: match[1],
          quote: match[2],
          url: match[3],
          after: match[4],
        });
      }

      // Deduplicate URLs inside one email so repeats share a slug.
      const urlToSlug = new Map();
      for (const m of matches) {
        if (shouldSkip(m.url)) {continue;}
        if (urlToSlug.has(m.url)) {continue;}

        const slug = shortSlug();
        try {
          await trackingRepository.createLink({
            emailLogId,
            url: m.url,
            slug,
          });
          urlToSlug.set(m.url, slug);
        } catch (err) {
          logger.warn('Failed to persist tracking link — skipping rewrite', {
            emailLogId,
            url: m.url,
            error: err.message,
          });
        }
      }

      // Second pass — rewrite hrefs using the slug map.
      rewrittenHtml = html.replace(
        HREF_REGEX,
        (full, before, quote, url, after) => {
          if (shouldSkip(url)) {return full;}
          const slug = urlToSlug.get(url);
          if (!slug) {return full;}
          const newUrl = buildClickUrl(slug);
          return `<a${before} href=${quote}${newUrl}${quote}${after}>`;
        },
      );

      // Append tracking pixel
      const pixelTag =
        `<img src="${buildPixelUrl(emailLogId)}" alt="" width="1" height="1" ` +
        'style="display:none!important;width:1px!important;height:1px!important;border:0!important;opacity:0!important" />';

      if (BODY_END_REGEX.test(rewrittenHtml)) {
        rewrittenHtml = rewrittenHtml.replace(BODY_END_REGEX, `${pixelTag}</body>`);
      } else {
        rewrittenHtml = `${rewrittenHtml}${pixelTag}`;
      }

      // ─── Post-rewrite structural validation ──────────────────
      // The differential check is intentional: many real-world marketing
      // emails ship with slightly invalid HTML (missing </td>, stray </p>,
      // etc.). We only fall back when OUR rewrite made things worse — not
      // when the input itself was already malformed.
      const origV = validateHtmlStructure(html);
      const newV = validateHtmlStructure(rewrittenHtml);
      const madeWorse =
        newV.depth > origV.depth || newV.mismatches > origV.mismatches;

      if (madeWorse) {
        logger.warn(
          'Tracking rewrite produced malformed HTML — falling back to original',
          {
            emailLogId,
            original: {
              valid: origV.valid,
              depth: origV.depth,
              mismatches: origV.mismatches,
            },
            rewritten: {
              valid: newV.valid,
              depth: newV.depth,
              mismatches: newV.mismatches,
              unclosed: newV.unclosed,
            },
          },
        );
        // Skip HTML tracking injection entirely. Text rewriting below is
        // independent and still runs. Persisted tracking_links rows for
        // this email become orphans but are harmless (CASCADE-deleted if
        // the email_log is ever removed).
        rewrittenHtml = html;
      }
    }

    // Also rewrite plain-text URLs — best-effort, replace exact occurrences.
    let rewrittenText = text;
    if (text && typeof text === 'string') {
      const urlRe = /\bhttps?:\/\/[^\s<>"')]+/gi;
      const seen = new Map();
      const urls = text.match(urlRe) || [];
      for (const url of urls) {
        if (shouldSkip(url) || seen.has(url)) {continue;}
        const slug = shortSlug();
        try {
          await trackingRepository.createLink({ emailLogId, url, slug });
          seen.set(url, slug);
        } catch (err) {
          logger.debug('text link persist failed', { error: err.message });
        }
      }
      rewrittenText = text.replace(urlRe, (u) =>
        seen.has(u) ? buildClickUrl(seen.get(u)) : u,
      );
      textLinks.push(...seen.keys());
    }

    return { html: rewrittenHtml, text: rewrittenText };
  } catch (err) {
    logger.warn('Tracking injection failed — using original bodies', {
      emailLogId,
      error: err.message,
    });
    return { html, text };
  }
};

/**
 * Record an open event and fire the email.opened webhook (only on first open).
 */
const recordOpen = async ({ emailLogId, emailLog, ip, userAgent, referer }) => {
  const evt = await trackingRepository.recordEvent({
    emailLogId,
    userId: emailLog.user_id,
    eventType: 'open',
    ip,
    userAgent,
    referer,
  });

  if (evt.firstOccurrence) {
    webhookDispatcher
      .emitEvent({
        userId: emailLog.user_id,
        eventType: 'email.opened',
        payload: {
          emailLogId,
          openedAt: evt.occurredAt,
          ip,
          userAgent,
        },
      })
      .catch((err) => logger.warn('email.opened emit failed', { error: err.message }));
  }
  return evt;
};

/**
 * Resolve a click slug back to its destination URL and record the event.
 * Returns { url, emailLogId } or null if unknown.
 */
const resolveAndRecordClick = async ({ slug, ip, userAgent, referer }) => {
  const link = await trackingRepository.findLinkBySlug(slug);
  if (!link) {return null;}

  const evt = await trackingRepository.recordEvent({
    emailLogId: link.email_log_id,
    userId: link.user_id,
    eventType: 'click',
    linkId: link.id,
    ip,
    userAgent,
    referer,
  });
  await trackingRepository.incrementLinkClick(link.id);

  if (evt.firstOccurrence) {
    webhookDispatcher
      .emitEvent({
        userId: link.user_id,
        eventType: 'email.clicked',
        payload: {
          emailLogId: link.email_log_id,
          url: link.url,
          clickedAt: evt.occurredAt,
          ip,
          userAgent,
        },
      })
      .catch((err) => logger.warn('email.clicked emit failed', { error: err.message }));
  }
  return { url: link.url, emailLogId: link.email_log_id };
};

module.exports = {
  injectTracking,
  buildPixelUrl,
  buildClickUrl,
  recordOpen,
  resolveAndRecordClick,
  validateHtmlStructure,
};
