/**
 * Certificate ID generation, normalization and validation.
 *
 * Pure, dependency-free — imported by the frontend (verify form, result page,
 * Studio), by the Vercel serverless functions (api/certificates/[slug].js,
 * api/studio/certificates.js) and by scripts/certificates. CRA's
 * ModuleScopePlugin only restricts imports *from inside* src/, so this single
 * file is the source of truth for every runtime.
 *
 * Current format (internship certificates):
 *   BLS-CERT-INT-XXXX-XXXX-C          e.g. BLS-CERT-INT-K7Q4-M9XD-H
 *   XXXX-XXXX = 8 random characters (cryptographically random, ~1.1 trillion
 *               combinations, so IDs can't be guessed or enumerated)
 *   C         = Luhn mod 32 check character: catches any single mistyped
 *               character and most swapped neighbours before a lookup.
 *   Alphabet: Crockford Base32 (0-9, A-Z without I, L, O, U), so look-alikes
 *   can't be confused; O/I/L typed by a person are read as 0/1/1.
 *
 * Older formats, still accepted so already-issued certificates verify:
 *   BLS-CERT-<YEAR>-<MON>-<NNN>        e.g. BLS-CERT-2026-AUG-001
 *   BLS-CERT-INT-<MON><YY><SERIAL>     e.g. BLS-CERT-INT-SEP261001
 *
 * The *_EXAMPLE constants are shown publicly as placeholders and format hints,
 * so they must never be a real issued certificate ID.
 */

const VERIFY_PATH_MARKER = "/verify-certificate/";

export const CERTIFICATE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford Base32
export const CERTIFICATE_PREFIX = "BLS-CERT-INT-";
export const CERTIFICATE_SLUG_PATTERN = /^BLS-CERT-INT-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]$/;
export const SERIAL_CERTIFICATE_SLUG_PATTERN = /^BLS-CERT-INT-(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\d{2}\d{4,6}$/;
export const LEGACY_CERTIFICATE_SLUG_PATTERN = /^BLS-CERT-\d{4}-[A-Z]{3}-\d{3,4}$/;
export const CERTIFICATE_FORMAT_EXAMPLE = "BLS-CERT-INT-XXXX-XXXX-X";
export const CERTIFICATE_SLUG_EXAMPLE = CERTIFICATE_FORMAT_EXAMPLE;
export const CERTIFICATE_VERIFY_BASE_URL = "https://www.brainlink.in/verify-certificate/";

/** Luhn mod 32 check character for a string of Crockford Base32 characters. */
export function certificateCheckChar(body) {
  const n = CERTIFICATE_ALPHABET.length;
  let factor = 2;
  let sum = 0;
  for (let i = body.length - 1; i >= 0; i--) {
    const code = CERTIFICATE_ALPHABET.indexOf(body[i]);
    if (code < 0) throw new Error(`Invalid character "${body[i]}"`);
    let addend = factor * code;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / n) + (addend % n);
    sum += addend;
  }
  return CERTIFICATE_ALPHABET[(n - (sum % n)) % n];
}

/**
 * Builds a new credential ID from 8 random bytes. Pass bytes from a
 * cryptographically secure source (Node: crypto.randomBytes(8); browser:
 * crypto.getRandomValues(new Uint8Array(8))). 256 is a multiple of 32, so
 * `byte % 32` is perfectly uniform.
 */
export function generateCertificateId(randomBytes) {
  if (!randomBytes || randomBytes.length < 8) throw new Error("generateCertificateId needs 8 random bytes");
  let body = "";
  for (let i = 0; i < 8; i++) body += CERTIFICATE_ALPHABET[randomBytes[i] % 32];
  return `${CERTIFICATE_PREFIX}${body.slice(0, 4)}-${body.slice(4)}-${certificateCheckChar(body)}`;
}

export function certificateVerifyUrl(slug) {
  return CERTIFICATE_VERIFY_BASE_URL + slug;
}

/**
 * If given a full verification URL (or bare path), returns just the
 * certificate ID segment after "/verify-certificate/". Otherwise returns
 * the input unchanged, so a plain certificate ID passes straight through.
 */
export function extractCertificateSlugFromUrl(input) {
  if (typeof input !== "string") return "";
  const idx = input.toLowerCase().indexOf(VERIFY_PATH_MARKER);
  if (idx === -1) return input;
  let rest = input.slice(idx + VERIFY_PATH_MARKER.length);
  rest = rest.split(/[?#]/)[0]; // drop any query string or hash
  rest = rest.replace(/\/+$/, ""); // drop trailing slash
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

/**
 * Converts an already-extracted certificate number/slug into canonical
 * slug form: uppercase, "/" and whitespace collapsed to a single "-",
 * repeated separators collapsed, no leading/trailing "-". For the current
 * random format, look-alike letters a person may type (O, I, L) are read
 * as 0, 1, 1.
 */
export function certificateNumberToSlug(raw) {
  if (typeof raw !== "string") return "";
  let value = raw.trim().toUpperCase();
  value = value.replace(/\//g, "-");
  value = value.replace(/[\s_]+/g, "-");
  value = value.replace(/-{2,}/g, "-");
  value = value.replace(/^-+|-+$/g, "");

  const m = /^BLS-CERT-INT-([0-9A-Z]{4})-?([0-9A-Z]{4})-?([0-9A-Z])$/.exec(value);
  if (m) {
    const fix = (s) => s.replace(/O/g, "0").replace(/[IL]/g, "1");
    value = `${CERTIFICATE_PREFIX}${fix(m[1])}-${fix(m[2])}-${fix(m[3])}`;
  }
  return value;
}

/**
 * Full pipeline: trim -> extract from URL if present -> canonical slug.
 * Accepts "BLS-CERT-INT-K7Q4-M9XD-H", "bls cert int k7q4m9xdh", the older
 * formats, a full verification URL, or an already-canonical slug.
 */
export function normalizeCertificateInput(input) {
  if (typeof input !== "string") return "";
  const trimmed = input.trim();
  if (!trimmed) return "";
  const extracted = extractCertificateSlugFromUrl(trimmed);
  return certificateNumberToSlug(extracted);
}

/**
 * True only for a well-formed canonical slug. Rejects anything containing
 * characters outside A-Z, 0-9 and "-" before checking the exact pattern —
 * so no HTML, script tags, SQL fragments or stray punctuation ever reach
 * a database query as a "certificate ID". Current-format IDs must also
 * carry a correct check character.
 */
export function validateCertificateSlug(slug) {
  if (typeof slug !== "string" || !slug) return false;
  if (!/^[A-Z0-9-]+$/.test(slug)) return false;
  if (CERTIFICATE_SLUG_PATTERN.test(slug)) {
    const [a, b, check] = slug.slice(CERTIFICATE_PREFIX.length).split("-");
    return certificateCheckChar(a + b) === check;
  }
  return SERIAL_CERTIFICATE_SLUG_PATTERN.test(slug) || LEGACY_CERTIFICATE_SLUG_PATTERN.test(slug);
}
