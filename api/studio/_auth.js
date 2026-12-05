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
/** Creates the Studio table / column on first use, so no manual SQL step is needed. */
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS studio_users (
          email      VARCHAR(254) PRIMARY KEY,
          added_by   VARCHAR(254),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`;
      // Who generated each certificate (internal only; never returned by the public lookup).
      await sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS created_by_email VARCHAR(254)`;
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
      console.error("studio api error:", err);
      return res.status(500).json({ error: "Something went wrong. Please try again." });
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
