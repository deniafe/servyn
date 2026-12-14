import "server-only";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s\-().]{8,}\d)/g;
const CARD_DIGITS_RE = /\b(?:\d[ -]*?){13,19}\b/g;
const UK_POSTCODE_RE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi;

export interface SanitizeOptions {
  /** Also redact full UK postcodes (e.g. for admin support/dispute text). */
  redactPostcodes?: boolean;
}

/**
 * Strip PII-like patterns (emails, phone numbers, card-like digit sequences,
 * and optionally full UK postcodes) from free-text before sending to an external LLM.
 */
export function sanitizeTextForLlm(raw: string, opts?: SanitizeOptions): string {
  let out = raw
    .replace(EMAIL_RE, "[redacted]")
    .replace(CARD_DIGITS_RE, "[redacted]")
    .replace(PHONE_RE, "[redacted]");
  if (opts?.redactPostcodes) {
    out = out.replace(UK_POSTCODE_RE, "[redacted-postcode]");
  }
  return out;
}
