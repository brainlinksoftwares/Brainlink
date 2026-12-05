import crypto from "crypto";
import { handle, requireUser, sql, readBody, HttpError, normalizeEmail, isEmail } from "./_auth.js";
import { generateCertificateId, validateCertificateSlug, normalizeCertificateInput } from "../../src/utils/certificateFormat.js";

/**
 * Internship certificates (signed-in, authorized Studio users).
 *   GET                                   → latest 500 certificates
 *   POST  { name, role, department, project?, email?, start, end, issue? }
 *                                         → creates the record with a new random
 *                                           credential ID, status "valid"
 *   PATCH { id, action: "revoke", reason? }  (owners only)
 *   PATCH { id, action: "restore" }          (owners only)
 */

const LIST_FIELDS = sql`
  certificate_slug AS id, recipient_name AS name, recipient_email AS email, internship_role AS role,
  department, project_name AS project, internship_start_date::text AS start, internship_end_date::text AS "end",
  issue_date::text AS issue, status, created_by_email AS created_by, created_at`;

function text(value, label, { required = false, max = 200 } = {}) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (required && !v) throw new HttpError(400, `${label} is required.`);
  if (v.length > max) throw new HttpError(400, `${label} is too long (max ${max} characters).`);
  return v || null;
}

function date(value, label, { required = false } = {}) {
  const v = String(value ?? "").trim();
  if (!v) {
    if (required) throw new HttpError(400, `${label} is required.`);
    return null;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1) throw new HttpError(400, `${label} must be a valid date.`);
  return v;
}

const rowsOf = (r) => r.map((x) => ({ ...x }));

export default handle(async (req, res) => {
  const user = await requireUser(req);

  if (req.method === "GET") {
    const rows = await sql`SELECT ${LIST_FIELDS} FROM certificates ORDER BY created_at DESC LIMIT 500`;
    return res.status(200).json({ certificates: rowsOf(rows) });
  }

  if (req.method === "POST") {
    const b = readBody(req);
    const name = text(b.name, "Intern name", { required: true });
    const role = text(b.role, "Internship role", { required: true });
    const department = text(b.department, "Department", { required: true });
    const project = text(b.project, "Project / client");
    const email = b.email ? normalizeEmail(b.email) : null;
    if (email && !isEmail(email)) throw new HttpError(400, "Intern email is not valid.");
    const start = date(b.start, "Start date", { required: true });
    const end = date(b.end, "End date", { required: true });
    const issue = date(b.issue, "Issue date") || new Date().toISOString().slice(0, 10);
    if (end < start) throw new HttpError(400, "End date is before the start date.");

    // The UNIQUE constraint on certificate_slug guarantees uniqueness; a clash
    // among ~1.1 trillion IDs is practically impossible, but retry if it happens.
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = generateCertificateId(crypto.randomBytes(8));
      try {
        const rows = await sql`
          INSERT INTO certificates (certificate_number, certificate_slug, recipient_name, recipient_email, certificate_title,
            internship_role, department, project_name, organisation_name, internship_start_date, internship_end_date,
            issue_date, status, issued_by, created_by_email)
          VALUES (${id}, ${id}, ${name}, ${email}, 'Certificate of Internship',
            ${role}, ${department}, ${project}, 'Brainlink Softwares', ${start}, ${end},
            ${issue}, 'valid', 'Brainlink Softwares', ${user.email})
          RETURNING ${LIST_FIELDS}`;
        return res.status(201).json({ certificate: rowsOf(rows)[0] });
      } catch (e) {
        if (!/duplicate key|unique/i.test(String(e.message))) throw e;
      }
    }
    throw new HttpError(500, "Could not create a unique credential ID. Please try again.");
  }

  if (req.method === "PATCH") {
    if (user.role !== "owner") throw new HttpError(403, "Only owners can revoke or restore certificates.");
    const b = readBody(req);
    const id = normalizeCertificateInput(String(b.id || ""));
    if (!validateCertificateSlug(id)) throw new HttpError(400, "Invalid credential ID.");

    let rows;
    if (b.action === "revoke") {
      const reason = text(b.reason, "Reason", { max: 500 }) || "This certificate has been revoked by Brainlink Softwares.";
      rows = await sql`
        UPDATE certificates SET status = 'revoked', revoked_at = NOW(), revocation_reason_public = ${reason}, updated_at = NOW()
        WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
    } else if (b.action === "restore") {
      rows = await sql`
        UPDATE certificates SET status = 'valid', revoked_at = NULL, revocation_reason_public = NULL, updated_at = NOW()
        WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
    } else {
      throw new HttpError(400, "Unknown action.");
    }
    if (!rows.length) throw new HttpError(404, "Certificate not found.");
    return res.status(200).json({ certificate: rowsOf(rows)[0] });
  }

  return res.status(405).json({ error: "Method not allowed" });
});
