#!/usr/bin/env node
/**
 * Issue internship certificates from the command line — bulk / offline
 * companion to the Studio portal (studio.brainlink.in), producing the same
 * official PDF.
 *
 *   One intern:
 *     npm run certificate -- --name "Riya Sharma" --role "Web Developer Intern" \
 *       --project "Gaon News" --start 2026-06-01 --end 2026-08-31 --db
 *
 *   Many interns from a CSV:
 *     npm run certificate -- --csv interns.csv --db
 *     headers: name,role,department,project,start,end,issue,expiry,email,title,signatory,designation
 *     (only name, role, start, end are required)
 *
 * Options
 *   --issue YYYY-MM-DD      issue date for everyone (default: today)
 *   --title "…"             default "Certificate of Internship"
 *   --signatory "…" --designation "…"   default: the Studio Settings defaults
 *   --stamp path.png        the authorised signatory stamp. If omitted, the private copy
 *   --signature path.png    uploaded in Studio Settings is read from the database.
 *   --db                    save records to the live database (status "valid").
 *                           Without it, an SQL file is written to run in Neon.
 *   --dry-run               check the input only
 *
 * Credential IDs are random (BLS-CERT-INT-XXXX-XXXX-C) — see
 * src/utils/certificateFormat.js. Output: certificates-out/<ID>/ (git-ignored).
 * PDFs are not uploaded to Google Drive from here; use "Upload" in Studio.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pathToFileURL } = require("url");
const QRCode = require("qrcode");
require("dotenv").config({ path: path.resolve(__dirname, "..", "..", ".env") });

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(ROOT, "certificates-out");
const LEDGER = path.join(OUT, "issued.csv");
const FONTS = path.join(ROOT, "src", "studio", "certificate", "fonts");
const LEDGER_COLS = ["id", "name", "email", "role", "department", "project", "start", "end", "issue", "expiry", "saved_to_db", "created_at"];

const importSrc = (rel) => import(pathToFileURL(path.join(ROOT, "src", rel)).href);

function fail(msg) { console.error(`\n✖ ${msg}\n`); process.exit(1); }

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) fail(`Unexpected argument: ${a}`);
    const key = a.slice(2);
    if (["db", "dry-run"].includes(key)) o[key] = true;
    else {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) fail(`--${key} needs a value`);
      o[key] = v; i++;
    }
  }
  return o;
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const csvCell = (v) => (/[",\n\r]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));

function checkDate(value, label, who, required = true) {
  const v = String(value || "").trim();
  if (!v && !required) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1) fail(`${who}: ${label} "${value}" must be a real date written as YYYY-MM-DD`);
  return v;
}

function toInterns(opts, defaults) {
  let records;
  if (opts.csv) {
    const file = path.resolve(opts.csv);
    if (!fs.existsSync(file)) fail(`CSV not found: ${file}`);
    const [header, ...rows] = parseCsv(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
    if (!header) fail("CSV is empty");
    const cols = header.map((h) => h.trim().toLowerCase());
    records = rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] || "").trim()])));
  } else {
    records = [opts];
  }
  if (!records.length) fail("No interns to issue");

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return records.map((r, i) => {
    const who = opts.csv ? `CSV row ${i + 2} (${r.name || "no name"})` : "Intern";
    for (const k of ["name", "role", "start", "end"]) if (!r[k]) fail(`${who}: missing "${k}"`);
    const start = checkDate(r.start, "start", who);
    const end = checkDate(r.end, "end", who);
    const issue = checkDate(r.issue || opts.issue || today, "issue", who);
    const expiry = checkDate(r.expiry || opts.expiry, "expiry", who, false);
    if (end < start) fail(`${who}: end date is before start date`);
    return {
      name: r.name.replace(/\s+/g, " ").trim(), role: r.role, department: r.department || "", project: r.project || "",
      email: (r.email || "").trim().toLowerCase(), start, end, issue, expiry,
      title: r.title || opts.title || "Certificate of Internship",
      organisation: defaults.organisation || "Brainlink Softwares",
      signatoryName: r.signatory || opts.signatory || defaults.signatoryName || "",
      signatoryTitle: r.designation || opts.designation || defaults.signatoryTitle || "",
    };
  });
}

function appendLedger(row) {
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(LEDGER)) fs.writeFileSync(LEDGER, LEDGER_COLS.join(",") + "\n");
  fs.appendFileSync(LEDGER, LEDGER_COLS.map((c) => csvCell(row[c])).join(",") + "\n");
}

const sqlLiteral = (v) => (v === null || v === undefined || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

function recordFor(i, id) {
  return {
    certificate_number: id, certificate_slug: id, recipient_name: i.name, recipient_email: i.email || null,
    certificate_title: i.title, internship_role: i.role, department: i.department || null,
    project_name: i.project || null, organisation_name: i.organisation,
    internship_start_date: i.start, internship_end_date: i.end, issue_date: i.issue, expiry_date: i.expiry || null,
    status: "valid", issued_by: i.organisation, signatory_name: i.signatoryName || null, signatory_title: i.signatoryTitle || null,
  };
}

const imageFile = (p, label) => {
  const file = path.resolve(p);
  if (!fs.existsSync(file)) fail(`${label} not found: ${file}`);
  return { bytes: fs.readFileSync(file), type: /\.jpe?g$/i.test(file) ? "jpg" : "png" };
};

(async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.csv && !opts.name) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, ""));
    process.exit(0);
  }

  // Private Studio assets (stamp, signature, signatory defaults) live in the database.
  let sql = null;
  if (process.env.DATABASE_URL) {
    const { neon } = require("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);
  }
  if (opts.db && !sql) fail("--db needs DATABASE_URL in .env");

  let stored = {};
  if (sql && (!opts.stamp || !opts.signatory)) {
    try {
      const rows = await sql`SELECT key, mime, data FROM studio_assets`;
      stored = Object.fromEntries(rows.map((r) => [r.key, r]));
    } catch (e) {
      if (!opts.stamp) fail(`Could not read the stamp from the database (${String(e.message).split("\n")[0]}). Pass --stamp path.png instead.`);
    }
  }
  let defaults = {};
  try { defaults = stored.defaults ? JSON.parse(stored.defaults.data) : {}; } catch { defaults = {}; }
  const fromDb = (k) => (stored[k] ? { bytes: Buffer.from(stored[k].data, "base64"), type: stored[k].mime === "image/jpeg" ? "jpg" : "png" } : null);
  const stamp = opts.stamp ? imageFile(opts.stamp, "Stamp") : fromDb("stamp");
  const signature = opts.signature ? imageFile(opts.signature, "Signature") : fromDb("signature");
  if (!stamp) fail("The authorised signatory stamp is required. Upload it in Studio → Settings, or pass --stamp path.png.");

  const interns = toInterns(opts, defaults);
  const { generateCertificateId, certificateVerifyUrl } = await importSrc("utils/certificateFormat.js");
  const { buildCertificatePdf, certificateFileName } = await importSrc("studio/certificate/certificatePdf.js");
  const newId = () => generateCertificateId(crypto.randomBytes(8));

  if (opts["dry-run"]) {
    console.log(`\nInput OK — ${interns.length} intern(s), stamp ${stamp ? "found" : "missing"}${signature ? ", signature found" : ""}.\n`);
    interns.forEach((i) => console.log(`  ${newId()}  ${i.name}`));
    return;
  }

  const font = (n) => fs.readFileSync(path.join(FONTS, `${n}.ttf`));
  const assets = {
    fonts: { light: font("Outfit-Light"), regular: font("Outfit-Regular"), medium: font("Outfit-Medium"), semibold: font("Outfit-SemiBold"), script: font("GreatVibes-Regular") },
    logo: fs.readFileSync(path.join(ROOT, "src", "assets", "logo", "logo.png")),
    stamp,
    signature: signature || undefined,
  };

  fs.mkdirSync(OUT, { recursive: true });
  const issued = [];
  const sqlLines = [];
  const transparent = { dark: "#0F2A2E", light: "#00000000" };

  for (const intern of interns) {
    let id, rec, saved = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      id = newId();
      rec = recordFor(intern, id);
      if (!opts.db) break;
      try {
        const cols = Object.keys(rec);
        await sql.query(`INSERT INTO certificates (${cols.join(", ")}) VALUES (${cols.map((_, k) => `$${k + 1}`).join(", ")})`, Object.values(rec));
        saved = true;
        break;
      } catch (e) {
        if (!/duplicate key|unique/i.test(String(e.message))) {
          fail(`Database insert failed for ${intern.name}: ${String(e.message).split("\n")[0]}\n  (Run without --db to get an SQL file instead.)`);
        }
      }
    }
    if (opts.db && !saved) fail(`Could not create a unique credential ID for ${intern.name}`);

    const verifyUrl = certificateVerifyUrl(id);
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id} - QR.png`), await QRCode.toBuffer(verifyUrl, { errorCorrectionLevel: "M", margin: 2, width: 1200, color: transparent }));
    fs.writeFileSync(path.join(dir, `${id} - QR.svg`), await QRCode.toString(verifyUrl, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: transparent }));
    const pdfPath = path.join(dir, `${certificateFileName(id, intern.name)}.pdf`);
    fs.writeFileSync(pdfPath, await buildCertificatePdf({ id, verifyUrl, ...intern }, assets));

    if (!saved) sqlLines.push(`INSERT INTO certificates (${Object.keys(rec).join(", ")})\nVALUES (${Object.values(rec).map(sqlLiteral).join(", ")});`);
    issued.push({ id, pdfPath, verifyUrl, intern, saved });
    appendLedger({ id, ...intern, saved_to_db: saved ? "yes" : "no", created_at: new Date().toISOString() });
  }

  let sqlFile = null;
  if (sqlLines.length) {
    sqlFile = path.join(OUT, `insert-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
    fs.writeFileSync(sqlFile, `-- Run this in the Neon SQL editor to make these certificates verifiable.\n${sqlLines.join("\n\n")}\n`);
  }

  console.log(`\n✔ Issued ${issued.length} certificate${issued.length === 1 ? "" : "s"}\n`);
  for (const x of issued) {
    console.log(`  ${x.id}  ${x.intern.name}`);
    console.log(`    verify:   ${x.verifyUrl}`);
    console.log(`    files:    ${path.relative(ROOT, path.dirname(x.pdfPath))}${path.sep}  (PDF + transparent QR png/svg)`);
    console.log(`    database: ${x.saved ? "saved ✔" : "NOT saved — run the SQL file below"}`);
  }
  if (sqlFile) console.log(`\n  SQL to run in Neon: ${path.relative(ROOT, sqlFile)}`);
  console.log(`  To show the PDF on the verify page, use "Upload" next to it in Studio.\n  Log: ${path.relative(ROOT, LEDGER)}\n`);
})().catch((e) => fail(e.stack || e.message));
