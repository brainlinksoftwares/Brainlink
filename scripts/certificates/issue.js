#!/usr/bin/env node
/**
 * Issue internship certificates from the command line (the Studio portal at
 * studio.brainlink.in does the same thing in the browser).
 *
 *   One intern:
 *     npm run certificate -- --name "Riya Sharma" --role "Web Developer Intern" \
 *       --department "Engineering" --project "Gaon News" --start 2026-06-01 --end 2026-08-31 --db
 *
 *   Many interns from a CSV (headers: name,role,department,project,start,end,issue,email,theme):
 *     npm run certificate -- --csv interns.csv --db
 *
 * Options
 *   --issue YYYY-MM-DD   issue date (default: today)
 *   --theme light|dark   certificate design (default: light, the official one)
 *   --db                 save the record to the live database (status "valid"), so the
 *                        QR code works immediately. Without it, an SQL file is written
 *                        for you to run in the Neon SQL editor.
 *   --no-pdf             skip the PDF (PDF needs Microsoft Word on Windows)
 *   --dry-run            check the input and show sample IDs; nothing is saved
 *
 * Credential IDs are random (e.g. BLS-CERT-INT-K7Q4-M9XD-H) — see
 * src/utils/certificateFormat.js. The database's UNIQUE constraint guarantees
 * no two certificates share an ID.
 *
 * Output: certificates-out/<ID>/ (git-ignored — it holds personal details)
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const { pathToFileURL } = require("url");
const QRCode = require("qrcode");
require("dotenv").config({ path: path.resolve(__dirname, "..", "..", ".env") });

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(ROOT, "certificates-out");
const LEDGER = path.join(OUT, "issued.csv");
const ASSETS = path.join(ROOT, "src", "studio", "certificate", "assets");
const LEDGER_COLS = ["id", "name", "email", "role", "department", "project", "start", "end", "issue", "theme", "saved_to_db", "created_at"];

const importSrc = (rel) => import(pathToFileURL(path.join(ROOT, "src", rel)).href);

// ── helpers ─────────────────────────────────────────────
function fail(msg) { console.error(`\n✖ ${msg}\n`); process.exit(1); }

function parseArgs(argv) {
  const o = { pdf: process.platform === "win32", theme: "light" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) fail(`Unexpected argument: ${a}`);
    const key = a.slice(2);
    if (["db", "dry-run"].includes(key)) o[key] = true;
    else if (key === "no-pdf") o.pdf = false;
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

function checkDate(value, label, who) {
  const v = String(value || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1) fail(`${who}: ${label} "${value}" must be a real date written as YYYY-MM-DD`);
  return v;
}

function toInterns(opts) {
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
    for (const k of ["name", "role", "department", "start", "end"]) if (!r[k]) fail(`${who}: missing "${k}"`);
    const start = checkDate(r.start, "start", who);
    const end = checkDate(r.end, "end", who);
    const issue = checkDate(r.issue || opts.issue || today, "issue", who);
    if (end < start) fail(`${who}: end date is before start date`);
    const theme = (r.theme || opts.theme || "light").toLowerCase();
    if (!["light", "dark"].includes(theme)) fail(`${who}: unknown theme "${theme}" (use light or dark)`);
    return {
      name: r.name.replace(/\s+/g, " ").trim(), role: r.role, department: r.department,
      project: r.project || "", email: (r.email || "").trim().toLowerCase(), start, end, issue, theme,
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
    certificate_title: "Certificate of Internship", internship_role: i.role, department: i.department,
    project_name: i.project || null, organisation_name: "Brainlink Softwares",
    internship_start_date: i.start, internship_end_date: i.end, issue_date: i.issue,
    status: "valid", issued_by: "Brainlink Softwares",
  };
}

// ── main ────────────────────────────────────────────────
(async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.csv && !opts.name) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, ""));
    process.exit(0);
  }
  const interns = toInterns(opts);

  const { generateCertificateId, certificateVerifyUrl } = await importSrc("utils/certificateFormat.js");
  const newId = () => generateCertificateId(crypto.randomBytes(8));

  if (opts["dry-run"]) {
    console.log(`\nInput OK — ${interns.length} intern(s). Example IDs (new ones are drawn when issuing):\n`);
    interns.forEach((i) => console.log(`  ${newId()}  ${i.name}`));
    return;
  }

  let sql = null;
  if (opts.db) {
    if (!process.env.DATABASE_URL) fail("--db needs DATABASE_URL in .env");
    const { neon } = require("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);
  }

  const { Packer } = require("docx");
  const { createCertificateDocument, certificateFileName, CERTIFICATE_THEMES } = await importSrc("studio/certificate/buildCertificate.js");
  const backgrounds = {
    light: fs.readFileSync(path.join(ASSETS, "bg-light.png")),
    dark: fs.readFileSync(path.join(ASSETS, "bg-dark.png")),
  };

  fs.mkdirSync(OUT, { recursive: true });
  const issued = [];
  const sqlLines = [];

  for (const intern of interns) {
    let id, rec, saved = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      id = newId();
      rec = recordFor(intern, id);
      if (!sql) break;
      try {
        await sql`
          INSERT INTO certificates (certificate_number, certificate_slug, recipient_name, recipient_email, certificate_title,
            internship_role, department, project_name, organisation_name, internship_start_date, internship_end_date,
            issue_date, status, issued_by)
          VALUES (${rec.certificate_number}, ${rec.certificate_slug}, ${rec.recipient_name}, ${rec.recipient_email}, ${rec.certificate_title},
            ${rec.internship_role}, ${rec.department}, ${rec.project_name}, ${rec.organisation_name}, ${rec.internship_start_date},
            ${rec.internship_end_date}, ${rec.issue_date}, ${rec.status}, ${rec.issued_by})`;
        saved = true;
        break;
      } catch (e) {
        if (!/duplicate key|unique/i.test(String(e.message))) {
          fail(`Database insert failed for ${intern.name}: ${String(e.message).split("\n")[0]}\n  (Use without --db to get an SQL file instead.)`);
        }
      }
    }
    if (sql && !saved) fail(`Could not create a unique credential ID for ${intern.name}`);

    const verifyUrl = certificateVerifyUrl(id);
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });
    const transparent = { dark: CERTIFICATE_THEMES[intern.theme].qrDark, light: "#00000000" };
    const qrPng = await QRCode.toBuffer(verifyUrl, { errorCorrectionLevel: "M", margin: 2, width: 1200, color: transparent });
    fs.writeFileSync(path.join(dir, `${id} - QR.png`), qrPng);
    fs.writeFileSync(path.join(dir, `${id} - QR.svg`), await QRCode.toString(verifyUrl, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: transparent }));

    const docxPath = path.join(dir, `${certificateFileName(id, intern.name)}.docx`);
    const doc = createCertificateDocument({ id, ...intern, verifyUrl }, { background: backgrounds[intern.theme], qrPng }, intern.theme);
    fs.writeFileSync(docxPath, await Packer.toBuffer(doc));

    if (!saved) sqlLines.push(`INSERT INTO certificates (${Object.keys(rec).join(", ")})\nVALUES (${Object.values(rec).map(sqlLiteral).join(", ")});`);
    issued.push({ id, docxPath, verifyUrl, intern, saved });
    appendLedger({ id, ...intern, saved_to_db: saved ? "yes" : "no", created_at: new Date().toISOString() });
  }

  if (opts.pdf && issued.length) {
    const ps = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "to-pdf.ps1"), ...issued.map((x) => x.docxPath)], { encoding: "utf8" });
    const out = `${ps.stdout || ""}${ps.stderr || ""}`.toLowerCase(); // Windows paths are case-insensitive
    for (const x of issued) x.pdf = out.includes(`ok ${x.docxPath.replace(/\.docx$/, ".pdf")}`.toLowerCase());
    if (issued.some((x) => !x.pdf)) console.warn(`⚠ Some PDFs were not created (is Microsoft Word installed?)\n${out.trim()}`);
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
    console.log(`    files:    ${path.relative(ROOT, path.dirname(x.docxPath))}${path.sep}  (docx${x.pdf ? " + pdf" : ""} + transparent QR png/svg)`);
    console.log(`    database: ${x.saved ? "saved ✔" : "NOT saved — run the SQL file below"}`);
  }
  if (sqlFile) console.log(`\n  SQL to run in Neon: ${path.relative(ROOT, sqlFile)}`);
  console.log(`  Log of everything issued: ${path.relative(ROOT, LEDGER)}\n`);
})().catch((e) => fail(e.stack || e.message));
