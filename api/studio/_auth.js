/**
 * Shared auth for the Studio API (not a route: Vercel ignores files that
 * start with "_").
 *
 * Every Studio request carries the Firebase ID token of a Google sign-in in
 * `Authorization: Bearer <token>`. We verify it here against Google's public
 * keys — signature, expiry, issuer and audience — so a request can't be
 * forged from the browser. Then the email must be on the access list:
 *   - owners: STUDIO_OWNER_EMAILS env var (comma-separated), or the defaults
 *     below. Owners manage the access list and can revoke certificates.
 *   - members: rows in the studio_users table, added by an owner in the portal.
 */
import { createRemoteJWKSet, jwtVerify } from "jose";
import { neon } from "@neondatabase/serverless";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || process.env.REACT_APP_FIREBASE_PROJECT_ID || "brainlinksoftwares";
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);
const DEFAULT_OWNERS = ["vishnoiaaditya29@gmail.com", "ceo.brainlink@gmail.com"];

export const sql = neon(process.env.DATABASE_URL);

export const normalizeEmail = (e) => String(e || "").trim().toLowerCase();
export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;

export function ownerEmails() {
  const fromEnv = (process.env.STUDIO_OWNER_EMAILS || "").split(",").map(normalizeEmail).filter(Boolean);
  return fromEnv.length ? fromEnv : DEFAULT_OWNERS;
}

let schemaReady = null;

// Postgres errors that just mean "someone else created it at the same moment".
const RACE_CODES = new Set(["42P07", "42701", "23505", "40P01"]);
const ignoreRace = (e) => {
  if (!RACE_CODES.has(e?.code)) throw e;
};

/**
 * Creates Studio's tables / columns on first use, so no manual SQL step is
 * needed. Checks first and only runs DDL for what is missing: several Studio
 * functions cold-start at the same moment, and concurrent
 * "CREATE TABLE IF NOT EXISTS" can fail in Postgres (that race was the cause
 * of intermittent "Something went wrong" errors).
 */
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const tables = await sql`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_name IN ('studio_users', 'studio_assets')`;
      const have = new Set(tables.map((t) => t.table_name));
      if (!have.has("studio_users")) {
        await sql`
          CREATE TABLE IF NOT EXISTS studio_users (
            email      VARCHAR(254) PRIMARY KEY,
            added_by   VARCHAR(254),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )`.catch(ignoreRace);
      }
      if (!have.has("studio_assets")) {
        // Private files (signatory stamp) and settings. Served only
        // to signed-in Studio users, never publicly.
        await sql`
          CREATE TABLE IF NOT EXISTS studio_assets (
            key        VARCHAR(40) PRIMARY KEY,
            mime       VARCHAR(80) NOT NULL,
            data       TEXT NOT NULL,
            updated_by VARCHAR(254),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )`.catch(ignoreRace);
      }
      const cols = await sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'certificates'
          AND column_name IN ('created_by_email', 'signatory_name', 'signatory_title', 'intern_documents')`;
      const haveCols = new Set(cols.map((c) => c.column_name));
      // Internal only; never returned by the public lookup.
      if (!haveCols.has("created_by_email")) await sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS created_by_email VARCHAR(254)`.catch(ignoreRace);
      if (!haveCols.has("signatory_name")) await sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS signatory_name VARCHAR(200)`.catch(ignoreRace);
      if (!haveCols.has("signatory_title")) await sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS signatory_title VARCHAR(200)`.catch(ignoreRace);
      // Offer letter + letter of recommendation details and their Drive links (JSON).
      if (!haveCols.has("intern_documents")) await sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS intern_documents JSONB`.catch(ignoreRace);
    })().catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Returns { email, name, role: "owner" | "member" } or throws HttpError(401/403). */
export async function requireUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new HttpError(401, "Please sign in.");

  let payload;
  try {
    ({ payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    }));
  } catch {
    throw new HttpError(401, "Your sign-in is invalid or has expired. Please sign in again.");
  }

  if (payload.firebase?.sign_in_provider !== "google.com") throw new HttpError(403, "Only Google sign-in is allowed.");
  const email = normalizeEmail(payload.email);
  if (!email || payload.email_verified !== true) throw new HttpError(403, "Your Google account email is not verified.");

  await ensureSchema();
  if (ownerEmails().includes(email)) return { email, name: payload.name || email, role: "owner" };

  const rows = await sql`SELECT email FROM studio_users WHERE email = ${email} LIMIT 1`;
  if (!rows.length) throw new HttpError(403, `${email} is not authorized to use Brainlink Studio.`);
  return { email, name: payload.name || email, role: "member" };
}

/** Wraps a handler: no caching, JSON errors, never leaks internal error details. */
export function handle(fn) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      // Log details server-side; give the client a short reference (a Postgres
      // error code or a random id) to quote, never the internal message.
      const ref = /^[0-9A-Z]{5}$/.test(err?.code || "") ? `DB-${err.code}` : Math.random().toString(36).slice(2, 8).toUpperCase();
      console.error(`studio api error [${ref}]:`, err);
      return res.status(500).json({ error: `Something went wrong on the server (ref ${ref}). Please try again.` });
    }
  };
}

export function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try {
    return JSON.parse(req.body || "{}");
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
}
