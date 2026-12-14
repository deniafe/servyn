/**
 * softModerationFilter — pure, synchronous profanity / PII filter.
 *
 * Returns `true` when the text should be held as `pending` for admin review.
 * Returns `false` when the text is clean and can be auto-published.
 *
 * Intentionally conservative. This is not a perfect filter — it is a first
 * pass to catch obvious violations. Admin can always override.
 */

// UK postcode pattern (partial or full): e.g. M1, M1 1AA, SW1A 1AA
const UK_POSTCODE_RE =
  /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i;

// UK mobile / landline patterns: 07xxx xxxxxx, +447xxx, 01xxx xxxxxx, 020 xxxx xxxx
const UK_PHONE_RE =
  /(?:\+44|0)(?:\s*\d){9,10}/;

// Email address pattern
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

// Profanity word-list (kept minimal — catches the most common violations without over-blocking)
const PROFANITY_TERMS = [
  "fuck",
  "shit",
  "cunt",
  "bitch",
  "bastard",
  "dickhead",
  "wanker",
  "twat",
  "arsehole",
  "asshole",
  "nigger",
  "paki",
  "chink",
];

const PROFANITY_RE = new RegExp(
  `\\b(${PROFANITY_TERMS.join("|")})`,
  "i",
);

/**
 * Returns `true` if the text should be held in `pending` state for admin review.
 * Returns `false` if the text is clean enough to auto-publish.
 */
export function softModerationFilter(text: string): boolean {
  if (!text || text.trim().length === 0) return false;
  if (UK_POSTCODE_RE.test(text)) return true;
  if (UK_PHONE_RE.test(text)) return true;
  if (EMAIL_RE.test(text)) return true;
  if (PROFANITY_RE.test(text)) return true;
  return false;
}
