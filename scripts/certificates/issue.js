#!/usr/bin/env node
/**
 * Issue internship certificates: credential ID + verification QR + Word/PDF + database record.
 *
 *   One intern:
 *     npm run certificate -- --name "Riya Sharma" --role "Web Developer Intern" \
 *       --department "Engineering" --project "Gaon News" --start 2026-06-01 --end 2026-08-31
 *
 *   Many interns from a CSV (headers: name,role,department,project,start,end,issue,email):
 *     npm run certificate -- --csv interns.csv
 *
 * Options
 *   --issue YYYY-MM-DD   issue date (default: today). Its month/year form the ID, e.g. SEP26.
 *   --theme light|dark   certificate design (default: light)
 *   --db                 also save the record to the live database (status "valid"), so the
 *                        QR code / verify page works immediately. Without it, an SQL file is
 *                        written instead for you to run in Neon.
 *   --no-pdf             skip the PDF (PDF needs Microsoft Word on Windows)
 *   --serial N           force the starting serial number (normally automatic)
 *   --offline            don't contact the database; number from the local issued.csv log
 *                        only (risk of reusing a number someone else already issued)
 *   --dry-run            only show which IDs would be issued
 *
 * Credential ID: BLS-CERT-INT-<MON><YY><SERIAL>, e.g. BLS-CERT-INT-SEP261001.
 * SERIAL is one running number across all months, starting at 1001. The next
 * number is taken from the database (and the local issued.csv log), and the
 * database's UNIQUE constraint guarantees no two certificates share an ID.
 *
 * Output: certificates-out/<ID>/ (git-ignored — it holds personal details)
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const QRCode = require("qrcode");
require("dotenv").config({ path: path.resolve(__dirname, "..", "..", ".env") });
const { buildCertificateDocx } = require("./template");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(ROOT, "certificates-out");
const LEDGER = path.join(OUT, "issued.csv");
const VERIFY_BASE = "https://www.brainlink.in/verify-certificate/";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PREFIX = "BLS-CERT-INT-";
const FIRST_SERIAL = 1001;
const LEDGER_COLS = ["id", "name", "email", "role", "department", "project", "start", "end", "issue", "theme", "saved_to_db", "created_at"];

// ── helpers ─────────────────────────────────────────────
function fail(msg) { console.error(`\n✖ ${msg}\n`); process.exit(1); }

function parseArgs(argv) {
  const o = { pdf: process.platform === "win32", theme: "light" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) fail(`Unexpected argument: ${a}`);
    const key = a.slice(2);
    if (["db", "dry-run", "offline"].includes(key)) o[key] = true;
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

function parseDate(value, label, who) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCMonth() !== +m[2] - 1) fail(`${who}: ${label} "${value}" must be a real date written as YYYY-MM-DD`);
  return d;
}
const iso = (d) => d.toISOString().slice(0, 10);
const prettyDate = (d) => `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const idFor = (issue, serial) => `${PREFIX}${MONTHS[issue.getUTCMonth()]}${String(issue.getUTCFullYear()).slice(2)}${serial}`;
const serialOf = (id) => {
  const m = /^BLS-CERT-INT-[A-Z]{3}\d{2}(\d{4,6})$/.exec(id || "");
  return m ? Number(m[1]) : null;
};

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

  const today = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
  return records.map((r, i) => {
    const who = opts.csv ? `CSV row ${i + 2} (${r.name || "no name"})` : "Intern";
    for (const k of ["name", "role", "department", "start", "end"]) {
      if (!r[k]) fail(`${who}: missing "${k}"`);
    }
    const start = parseDate(r.start, "start", who);
    const end = parseDate(r.end, "end", who);
    const issue = parseDate(r.issue || opts.issue, "issue", who) || today;
    if (end < start) fail(`${who}: end date is before start date`);
    return {
      name: r.name.replace(/\s+/g, " ").trim(),
      role: r.role, department: r.department, project: r.project || "",
      email: r.email || "", start, end, issue,
      theme: (r.theme || opts.theme || "light").toLowerCase(),
    };
  });
}

function readLedger() {
  if (!fs.existsSync(LEDGER)) return [];
  const [header, ...rows] = parseCsv(fs.readFileSync(LEDGER, "utf8"));
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

function appendLedger(rows) {
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(LEDGER)) fs.writeFileSync(LEDGER, LEDGER_COLS.join(",") + "\n");
  fs.appendFileSync(LEDGER, rows.map((r) => LEDGER_COLS.map((c) => csvCell(r[c])).join(",")).join("\n") + "\n");
}

async function getDb(offline) {
  if (offline || !process.env.DATABASE_URL) return null;
  const { neon } = require("@neondatabase/serverless");
  return neon(process.env.DATABASE_URL);
}

async function highestSerial(sql) {
  let max = FIRST_SERIAL - 1;
  for (const r of readLedger()) max = Math.max(max, serialOf(r.id) || 0);
  if (sql) {
    let rows;
    try {
      rows = await sql`SELECT certificate_slug FROM certificates WHERE certificate_slug LIKE ${PREFIX + "%"}`;
    } catch (e) {
      fail(`Could not reach the database to find the next serial number (${e.message.split("\n")[0]}).\n` +
        "  Check your internet connection and DATABASE_URL, or pass --serial N, or --offline to use the local log only.");
    }
    for (const r of rows) max = Math.max(max, serialOf(r.certificate_slug) || 0);
  }
  return max;
}

function recordFor(intern, id) {
  return {
    certificate_number: id,
    certificate_slug: id,
    recipient_name: intern.name,
    recipient_email: intern.email || null,
    certificate_title: "Certificate of Internship",
    internship_role: intern.role,
    department: intern.department,
    project_name: intern.project || null,
    organisation_name: "Brainlink Softwares",
    internship_start_date: iso(intern.start),
    internship_end_date: iso(intern.end),
    issue_date: iso(intern.issue),
    status: "valid",
    issued_by: "Brainlink Softwares",
  };
}

async function insertRecord(sql, rec) {
  await sql`
    INSERT INTO certificates (certificate_number, certificate_slug, recipient_name, recipient_email, certificate_title,
      internship_role, department, project_name, organisation_name, internship_start_date, internship_end_date,
      issue_date, status, issued_by)
    VALUES (${rec.certificate_number}, ${rec.certificate_slug}, ${rec.recipient_name}, ${rec.recipient_email}, ${rec.certificate_title},
      ${rec.internship_role}, ${rec.department}, ${rec.project_name}, ${rec.organisation_name}, ${rec.internship_start_date},
      ${rec.internship_end_date}, ${rec.issue_date}, ${rec.status}, ${rec.issued_by})`;
}

const sqlLiteral = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
function insertSql(rec) {
  const cols = Object.keys(rec);
  return `INSERT INTO certificates (${cols.join(", ")})\nVALUES (${cols.map((c) => sqlLiteral(rec[c])).join(", ")});`;
}

// ── main ────────────────────────────────────────────────
(async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.csv && !opts.name) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\n?/, "").replace(/^ \* ?/gm, ""));
    process.exit(0);
  }
  const interns = toInterns(opts);
  for (const i of interns) if (!["light", "dark"].includes(i.theme)) fail(`Unknown theme "${i.theme}" (use light or dark)`);

  if (opts.db && opts.offline) fail("--db and --offline can't be used together");
  const sql = await getDb(opts.offline);
  if (opts.db && !sql) fail("--db needs DATABASE_URL in .env");
  if (!sql && !opts.offline && !opts.serial) fail("No DATABASE_URL in .env, so the next serial number can't be checked. Pass --serial N or --offline.");
  if (!sql) console.log("ℹ Not using the database — serial numbers come from certificates-out/issued.csv only.");

  let next = opts.serial ? Number(opts.serial) : (await highestSerial(opts.serial ? null : sql)) + 1;
  if (!Number.isInteger(next) || next < 1000 || next > 999999) fail("--serial must be a whole number from 1000 to 999999");

  if (opts["dry-run"]) {
    interns.forEach((i, k) => console.log(`${idFor(i.issue, next + k)}  ${i.name}`));
    return;
  }

  fs.mkdirSync(OUT, { recursive: true });
  const issued = [];
  const sqlLines = [];

  for (const intern of interns) {
    // Claim an ID. With --db the UNIQUE constraint is the source of truth: if
    // someone else took this number meanwhile, move to the next one.
    let id, rec, saved = false;
    for (let attempt = 0; attempt < 20; attempt++, next++) {
      id = idFor(intern.issue, next);
      rec = recordFor(intern, id);
      if (!opts.db) break;
      try {
        await insertRecord(sql, rec);
        saved = true;
        break;
      } catch (e) {
        if (!/duplicate key|unique/i.test(String(e.message))) fail(`Database insert failed for ${intern.name}: ${e.message}`);
      }
    }
    if (opts.db && !saved) fail(`Could not find a free credential ID for ${intern.name}`);
    next++;

    const verifyUrl = VERIFY_BASE + id;
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });

    const qrPng = await QRCode.toBuffer(verifyUrl, {
      errorCorrectionLevel: "M", margin: 2, width: 600,
      color: intern.theme === "dark" ? { dark: "#05090A", light: "#F0FDFA" } : { dark: "#0F2A2E", light: "#FFFFFF" },
    });
    fs.writeFileSync(path.join(dir, "qr.png"), qrPng);

    const fileBase = `${id} - ${intern.name.replace(/[\\/:*?"<>|]/g, "")}`;
    const docxPath = path.join(dir, `${fileBase}.docx`);
    fs.writeFileSync(docxPath, await buildCertificateDocx({
      id, name: intern.name, role: intern.role, department: intern.department, project: intern.project,
      startText: prettyDate(intern.start), endText: prettyDate(intern.end), issueText: prettyDate(intern.issue), verifyUrl,
    }, qrPng, intern.theme));

    if (!saved) sqlLines.push(insertSql(rec));
    issued.push({ id, docxPath, verifyUrl, intern, saved });
    appendLedger([{
      id, name: intern.name, email: intern.email, role: intern.role, department: intern.department, project: intern.project,
      start: iso(intern.start), end: iso(intern.end), issue: iso(intern.issue), theme: intern.theme,
      saved_to_db: saved ? "yes" : "no", created_at: new Date().toISOString(),
    }]);
  }

  if (opts.pdf && issued.length) {
    const ps = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "to-pdf.ps1"), ...issued.map((x) => x.docxPath)], { encoding: "utf8" });
    const out = `${ps.stdout || ""}${ps.stderr || ""}`;
    const okLines = out.toLowerCase(); // Windows paths are case-insensitive (Word reports "C:\", Node may give "c:\")
    for (const x of issued) x.pdf = okLines.includes(`ok ${x.docxPath.replace(/\.docx$/, ".pdf")}`.toLowerCase());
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
    console.log(`    verify: ${x.verifyUrl}`);
    console.log(`    files:  ${path.relative(ROOT, path.dirname(x.docxPath))}${path.sep}  (docx${x.pdf ? " + pdf" : ""} + qr.png)`);
    console.log(`    database: ${x.saved ? "saved ✔" : "NOT saved — run the SQL file below"}`);
  }
  if (sqlFile) console.log(`\n  SQL to run in Neon: ${path.relative(ROOT, sqlFile)}`);
  console.log(`  Log of everything issued: ${path.relative(ROOT, LEDGER)}\n`);
})().catch((e) => fail(e.stack || e.message));
