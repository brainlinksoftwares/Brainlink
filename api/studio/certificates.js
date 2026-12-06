import crypto from "crypto";
import { handle, requireUser, sql, readBody, HttpError, normalizeEmail, isEmail } from "./_auth.js";
import { generateCertificateId, validateCertificateSlug, normalizeCertificateInput } from "../../src/utils/certificateFormat.js";

/**
 * Internship certificates (signed-in, authorized Studio users).
 *
 *   GET                       → latest 500 certificates
 *   POST  { name, role, start, end, issue,            (required)
 *           department?, project?, email?, title?, organisation?,
 *           signatoryName?, signatoryTitle?, expiry?, status?, publicNote?, internalNote?,
 *           documents?: { offer: {date, stipendType, stipendAmount, mode}, lor: {date, work, qualities, recommendFor} } }
 *                             → new record with a random credential ID
 *   PATCH { id, action: "set-file", url, doc? }   attach (or with "" remove) a Google Drive PDF link —
 *                                                 doc: "certificate" (default) | "offer" | "lor"  (any member)
 *   PATCH { id, action: "set-documents", documents }   save offer letter / LOR details (any member)
 *   PATCH { id, action: "revoke", reason? } (owners)
 *   PATCH { id, action: "restore" }         (owners)
 *   DELETE ?id=…                            (owners) — permanently removes the record
 */

const LIST_FIELDS = sql`
  certificate_slug AS id, recipient_name AS name, recipient_email AS email, certificate_title AS title,
  internship_role AS role, department, project_name AS project, organisation_name AS organisation,
  internship_start_date::text AS start, internship_end_date::text AS "end", issue_date::text AS issue,
  expiry_date::text AS expiry, status, public_note AS "publicNote", internal_note AS "internalNote",
  signatory_name AS "signatoryName", signatory_title AS "signatoryTitle",
  certificate_file_url AS "fileUrl", revocation_reason_public AS "revokedReason", intern_documents AS documents,
  created_by_email AS "createdBy", created_at AS "createdAt"`;

function text(value, label, { required = false, max = 200 } = {}) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (required && !v) throw new HttpError(400, `${label} is required.`);
  if (v.length > max) throw new HttpError(400, `${label} is too long (max ${max} characters).`);
  return v || null;
}

function longText(value, label, max = 1000) {
  const v = String(value ?? "").trim();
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

/**
 * Only Google Drive file links may be attached (they are shown — and the PDF
 * previewed — on the public verify page). Accepts the usual share-link forms
 * (…/file/d/<id>/view?usp=sharing, …/open?id=<id>, …/uc?id=<id>) and stores
 * the canonical …/file/d/<id>/view. Empty clears the link.
 */
function driveUrl(value) {
  const v = String(value || "").trim();
  if (!v) return null;
  let id = null;
  try {
    const u = new URL(v);
    if (u.protocol === "https:" && u.hostname === "drive.google.com") {
      id = /^\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,200})(?:\/|$)/.exec(u.pathname)?.[1]
        || (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get("id") : null);
    }
  } catch {
    id = null;
  }
  if (!id || !/^[A-Za-z0-9_-]{10,200}$/.test(id)) {
    throw new HttpError(400, "Paste a Google Drive file link (Share → Copy link), e.g. https://drive.google.com/file/d/…/view");
  }
  return `https://drive.google.com/file/d/${id}/view`;
}

const MODES = ["Remote", "On-site", "Hybrid"];

/**
 * Validates offer letter / LOR details. Drive links (fileUrl) are kept from
 * `existing` — they are only changed through the "set-file" action.
 */
function documentsFrom(input, existing = {}) {
  const o = input?.offer || {};
  const l = input?.lor || {};
  const amount = String(o.stipendAmount ?? "").replace(/[^\d.]/g, "").slice(0, 12);
  const doc = {
    offer: {
      date: date(o.date, "Offer letter date"),
      stipendType: o.stipendType === "paid" ? "paid" : "unpaid",
      stipendAmount: o.stipendType === "paid" ? amount || null : null,
      mode: MODES.includes(o.mode) ? o.mode : null,
      fileUrl: existing.offer?.fileUrl || null,
    },
    lor: {
      date: date(l.date, "Recommendation letter date"),
      work: longText(l.work, "Work summary", 1500),
      qualities: longText(l.qualities, "Qualities", 1500),
      recommendFor: text(l.recommendFor, "Recommended for", { max: 200 }),
      fileUrl: existing.lor?.fileUrl || null,
    },
  };
  if (doc.offer.stipendType === "paid" && !(Number(doc.offer.stipendAmount) > 0)) throw new HttpError(400, "Enter the monthly stipend amount.");
  return doc;
}

const idFrom = (raw) => {
  const id = normalizeCertificateInput(String(raw || ""));
  if (!validateCertificateSlug(id)) throw new HttpError(400, "Invalid credential ID.");
  return id;
};

const plain = (rows) => rows.map((x) => ({ ...x }));

export default handle(async (req, res) => {
  const user = await requireUser(req);
  const isOwner = user.role === "owner";

  if (req.method === "GET") {
    const rows = await sql`SELECT ${LIST_FIELDS} FROM certificates ORDER BY created_at DESC LIMIT 500`;
    return res.status(200).json({ certificates: plain(rows) });
  }

  if (req.method === "POST") {
    const b = readBody(req);
    const f = {
      name: text(b.name, "Intern name", { required: true }),
      email: b.email ? normalizeEmail(b.email) : null,
      title: text(b.title, "Certificate title", { max: 120 }) || "Certificate of Internship",
      role: text(b.role, "Internship role", { required: true }),
      department: text(b.department, "Department"),
      project: text(b.project, "Project / client"),
      organisation: text(b.organisation, "Organisation") || "Brainlink Softwares",
      start: date(b.start, "Start date", { required: true }),
      end: date(b.end, "End date", { required: true }),
      issue: date(b.issue, "Issue date") || new Date().toISOString().slice(0, 10),
      expiry: date(b.expiry, "Expiry date"),
      status: b.status === "pending" ? "pending" : "valid",
      publicNote: longText(b.publicNote, "Public note"),
      internalNote: longText(b.internalNote, "Internal note", 2000),
      signatoryName: text(b.signatoryName, "Signatory name"),
      signatoryTitle: text(b.signatoryTitle, "Signatory designation"),
    };
    if (f.email && !isEmail(f.email)) throw new HttpError(400, "Intern email is not valid.");
    if (f.end < f.start) throw new HttpError(400, "End date is before the start date.");
    if (f.expiry && f.expiry < f.issue) throw new HttpError(400, "Expiry date is before the issue date.");
    const documents = JSON.stringify(documentsFrom(b.documents));

    // The UNIQUE constraint on certificate_slug guarantees uniqueness; a clash
    // among ~1.1 trillion IDs is practically impossible, but retry if it happens.
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = generateCertificateId(crypto.randomBytes(8));
      try {
        const rows = await sql`
          INSERT INTO certificates (certificate_number, certificate_slug, recipient_name, recipient_email, certificate_title,
            internship_role, department, project_name, organisation_name, internship_start_date, internship_end_date,
            issue_date, expiry_date, status, public_note, internal_note, issued_by, signatory_name, signatory_title, created_by_email,
            intern_documents)
          VALUES (${id}, ${id}, ${f.name}, ${f.email}, ${f.title},
            ${f.role}, ${f.department}, ${f.project}, ${f.organisation}, ${f.start}, ${f.end},
            ${f.issue}, ${f.expiry}, ${f.status}, ${f.publicNote}, ${f.internalNote}, ${f.organisation},
            ${f.signatoryName}, ${f.signatoryTitle}, ${user.email}, ${documents}::jsonb)
          RETURNING ${LIST_FIELDS}`;
        return res.status(201).json({ certificate: plain(rows)[0] });
      } catch (e) {
        if (!/duplicate key|unique/i.test(String(e.message))) throw e;
      }
    }
    throw new HttpError(500, "Could not create a unique credential ID. Please try again.");
  }

  if (req.method === "PATCH") {
    const b = readBody(req);
    const id = idFrom(b.id);
    let rows;
    if (b.action === "set-file") {
      const url = driveUrl(b.url);
      const doc = b.doc || "certificate";
      if (doc === "certificate") {
        rows = await sql`
          UPDATE certificates SET certificate_file_url = ${url}, updated_at = NOW()
          WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
      } else if (doc === "offer" || doc === "lor") {
        const current = await sql`SELECT intern_documents AS d FROM certificates WHERE certificate_slug = ${id}`;
        if (!current.length) throw new HttpError(404, "Certificate not found.");
        const d = current[0].d || {};
        d[doc] = { ...(d[doc] || {}), fileUrl: url };
        rows = await sql`
          UPDATE certificates SET intern_documents = ${JSON.stringify(d)}::jsonb, updated_at = NOW()
          WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
      } else {
        throw new HttpError(400, "Unknown document.");
      }
    } else if (b.action === "set-documents") {
      const current = await sql`SELECT intern_documents AS d FROM certificates WHERE certificate_slug = ${id}`;
      if (!current.length) throw new HttpError(404, "Certificate not found.");
      const d = documentsFrom(b.documents, current[0].d || {});
      rows = await sql`
        UPDATE certificates SET intern_documents = ${JSON.stringify(d)}::jsonb, updated_at = NOW()
        WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
    } else if (b.action === "revoke" || b.action === "restore") {
      if (!isOwner) throw new HttpError(403, "Only owners can revoke or restore certificates.");
      if (b.action === "revoke") {
        const reason = longText(b.reason, "Reason", 500) || "This certificate has been revoked by Brainlink Softwares.";
        rows = await sql`
          UPDATE certificates SET status = 'revoked', revoked_at = NOW(), revocation_reason_public = ${reason}, updated_at = NOW()
          WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
      } else {
        rows = await sql`
          UPDATE certificates SET status = 'valid', revoked_at = NULL, revocation_reason_public = NULL, updated_at = NOW()
          WHERE certificate_slug = ${id} RETURNING ${LIST_FIELDS}`;
      }
    } else {
      throw new HttpError(400, "Unknown action.");
    }
    if (!rows.length) throw new HttpError(404, "Certificate not found.");
    return res.status(200).json({ certificate: plain(rows)[0] });
  }

  if (req.method === "DELETE") {
    if (!isOwner) throw new HttpError(403, "Only owners can delete certificates.");
    const id = idFrom(req.query.id);
    const rows = await sql`DELETE FROM certificates WHERE certificate_slug = ${id} RETURNING certificate_slug AS id, certificate_file_url AS "fileUrl"`;
    if (!rows.length) throw new HttpError(404, "Certificate not found.");
    return res.status(200).json({ deleted: rows[0] });
  }

  return res.status(405).json({ error: "Method not allowed" });
});
