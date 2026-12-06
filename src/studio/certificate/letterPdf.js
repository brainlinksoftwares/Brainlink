/**
 * Brainlink Softwares offer letter and letter of recommendation, as PDFs.
 *
 * Shared by Studio (browser) and Node. Same assets as the certificate
 * (Outfit fonts, logo, the private signatory stamp) and the intern's
 * credential ID, with a QR code to its verification page on every page.
 *
 * Layout: A4 portrait letterhead — logo and company block, date and
 * credential ID, double rule; justified body text that flows across pages;
 * footer with address, contact, verification QR and page numbers; the
 * authorised signatory's stamp in the sign-off.
 */
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { siteConfig } from "../../data/siteConfig.js";
import { formatCertificateDate } from "./certificatePdf.js";
import {
  firstName, defaultLorWork, defaultLorQualities, defaultRecommendFor, durationText, formatStipend,
} from "./letterText.js";

const PW = 595.28; // A4 portrait
const PH = 841.89;
const ML = 64;
const MR = 64;
const CW = PW - ML - MR;
const CONTENT_TOP = PH - 150;
const CONTENT_BOTTOM = 112;

const hex = (h) => {
  const n = parseInt(h.replace("#", ""), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const C = {
  ink: hex("#0F2A2E"),
  body: hex("#2E4245"),
  muted: hex("#6E8583"),
  teal: hex("#0F766E"),
  deep: hex("#0F4C47"),
  hair: hex("#B7D4CF"),
  tint: hex("#F1F8F6"),
};

const article = (word) => (/^[aeiou]/i.test(String(word || "").trim()) ? "an" : "a");
const ORG = "Brainlink Softwares";

export function letterFileName(kind, id, name) {
  const label = kind === "offer" ? "Offer Letter" : "Letter of Recommendation";
  return `${id} - ${String(name).replace(/[\\/:*?"<>|]/g, "").trim()} - ${label}`;
}

/**
 * @param {"offer"|"lor"} kind
 * @param {object} c  intern record: id, verifyUrl, name, role, department?, project?, start, end,
 *                    signatoryName?, signatoryTitle?, organisation?,
 *                    offer: { date?, stipendType?, stipendAmount?, mode? },
 *                    lor:   { date?, work?, qualities?, recommendFor? }
 * @param {object} a  { fonts: {light, regular, medium, semibold}, logo, stamp: {bytes, type} }
 * @returns {Promise<Uint8Array>}
 */
export async function buildLetterPdf(kind, c, a) {
  if (!a.stamp) throw new Error("The authorised signatory stamp is required.");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const title = kind === "offer" ? "Offer Letter" : "Letter of Recommendation";
  const organisation = (c.organisation || ORG).trim();
  pdf.setTitle(`${title} — ${c.name}`);
  pdf.setSubject(c.id);
  pdf.setAuthor(organisation);
  pdf.setCreator("Brainlink Studio");
  pdf.setProducer("Brainlink Studio");
  pdf.setKeywords([c.id, c.verifyUrl]);

  const F = {
    light: await pdf.embedFont(a.fonts.light, { subset: true }),
    regular: await pdf.embedFont(a.fonts.regular, { subset: true }),
    medium: await pdf.embedFont(a.fonts.medium, { subset: true }),
    semibold: await pdf.embedFont(a.fonts.semibold, { subset: true }),
  };
  const logo = await pdf.embedPng(a.logo);
  const stamp = a.stamp.type === "jpg" ? await pdf.embedJpg(a.stamp.bytes) : await pdf.embedPng(a.stamp.bytes);
  const qr = QRCode.create(c.verifyUrl, { errorCorrectionLevel: "M" });

  const docDate = formatCertificateDate(kind === "offer" ? c.offer?.date || c.start : c.lor?.date || c.issue || c.end);
  const pages = [];
  let page;
  let y;

  // ── primitives ──
  const textW = (t, font, size) => font.widthOfTextAtSize(t, size);
  const draw = (pg, t, x, yy, font, size, color = C.body, align = "left") => {
    const w = textW(t, font, size);
    const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    pg.drawText(t, { x: left, y: yy, font, size, color });
    return w;
  };

  const header = (pg) => {
    pg.drawRectangle({ x: 0, y: PH - 4, width: PW, height: 4, color: C.deep });
    pg.drawRectangle({ x: 0, y: PH - 5.6, width: PW, height: 1.6, color: C.teal });
    pg.drawImage(logo, { x: ML, y: PH - 98, width: 46, height: 46 });
    const rx = PW - MR;
    draw(pg, "BRAINLINK SOFTWARES", rx, PH - 60, F.semibold, 11, C.teal, "right");
    draw(pg, `MSME Registered · ${siteConfig.msmeUdyam}`, rx, PH - 72, F.regular, 7.5, C.muted, "right");
    draw(pg, `Date: ${docDate}`, rx, PH - 90, F.light, 9, C.body, "right");
    const idW = textW(c.id, F.semibold, 9);
    draw(pg, c.id, rx, PH - 102, F.semibold, 9, C.ink, "right");
    draw(pg, "Credential ID: ", rx - idW, PH - 102, F.light, 9, C.body, "right");
    pg.drawLine({ start: { x: ML, y: PH - 118 }, end: { x: PW - MR, y: PH - 118 }, thickness: 1.6, color: C.deep });
    pg.drawLine({ start: { x: ML, y: PH - 121.5 }, end: { x: PW - MR, y: PH - 121.5 }, thickness: 0.6, color: C.hair });
    const wm = 300;
    pg.drawImage(logo, { x: PW / 2 - wm / 2, y: PH / 2 - wm / 2 - 30, width: wm, height: wm, opacity: 0.028 });
  };

  const footer = (pg, n, total) => {
    pg.drawLine({ start: { x: ML, y: 88 }, end: { x: PW - MR, y: 88 }, thickness: 0.5, color: C.hair });
    draw(pg, `${ORG}  ·  MSME ${siteConfig.msmeUdyam}`, ML, 74, F.semibold, 7.5, C.ink);
    // Address wraps within the left part so it never runs into the verification block.
    let fy = 63;
    for (const line of wrap([{ t: siteConfig.address, font: F.regular }], 6.8, 300)) {
      draw(pg, line.map((w) => w.t).join(""), ML, fy, F.regular, 6.8, C.muted);
      fy -= 9.5;
    }
    draw(pg, `${siteConfig.email}  ·  ${siteConfig.phone}  ·  ${siteConfig.domain}`, ML, fy, F.regular, 6.8, C.muted);
    const qs = 42;
    const qx = PW - MR - qs;
    const qy = 44;
    const n2 = qr.modules.size;
    const cell = qs / n2;
    for (let r = 0; r < n2; r++) {
      for (let col = 0; col < n2; col++) {
        if (qr.modules.get(r, col)) pg.drawRectangle({ x: qx + col * cell, y: qy + (n2 - 1 - r) * cell, width: cell + 0.02, height: cell + 0.02, color: C.ink });
      }
    }
    const tx = qx - 8;
    draw(pg, "Scan to verify", tx, 74, F.regular, 6.8, C.muted, "right");
    draw(pg, c.id, tx, 63, F.semibold, 6.8, C.ink, "right");
    draw(pg, `Page ${n} of ${total}`, tx, 52, F.regular, 6.8, C.muted, "right");
  };

  const newPage = () => {
    page = pdf.addPage([PW, PH]);
    pages.push(page);
    header(page);
    y = CONTENT_TOP;
  };
  const ensure = (h) => { if (y - h < CONTENT_BOTTOM) newPage(); };

  /** Wraps rich runs [{t, font}] into lines of words for width `max`. */
  const wrap = (runs, size, max) => {
    const words = [];
    for (const r of runs) for (const part of String(r.t).split(/(\s+)/)) if (part) words.push({ t: part, font: r.font, color: r.color, space: /^\s+$/.test(part) });
    const lines = [[]];
    let lw = 0;
    for (const w of words) {
      const ww = textW(w.space ? " " : w.t, w.font, size);
      const cur = lines[lines.length - 1];
      if (!w.space && lw + ww > max && cur.length) {
        while (cur.length && cur[cur.length - 1].space) cur.pop();
        lines.push([]);
        lw = 0;
      }
      if (w.space && !lines[lines.length - 1].length) continue;
      lines[lines.length - 1].push({ ...w, t: w.space ? " " : w.t, w: ww });
      lw += ww;
    }
    while (lines.length && !lines[lines.length - 1].length) lines.pop();
    return lines;
  };

  /** Justified paragraph that can break across pages. */
  const paragraph = (runs, { size = 10, lead = 14.6, after = 7, justify = true, x = ML, max = CW, color = C.body } = {}) => {
    const lines = wrap(runs.map((r) => ({ color, ...r })), size, max);
    lines.forEach((line, i) => {
      ensure(lead);
      y -= lead - (i === 0 ? 4 : 0);
      const natural = line.reduce((s, w) => s + w.w, 0);
      const spaces = line.filter((w) => w.space).length;
      const extra = justify && i < lines.length - 1 && spaces ? (max - natural) / spaces : 0;
      let cx = x;
      for (const w of line) {
        if (!w.space) page.drawText(w.t, { x: cx, y, size, font: w.font, color: w.color || color });
        cx += w.w + (w.space ? extra : 0);
      }
    });
    y -= after;
  };
  const p = (text, opts) => paragraph([{ t: text, font: F.regular }], opts);
  const heading = (t) => {
    ensure(14 + 30); // keep a heading with the first lines after it
    y -= 3;
    draw(page, t, ML, y - 10, F.semibold, 10, C.teal);
    y -= 11;
  };
  const centered = (t, font, size, color, gapBefore, gapAfter) => {
    y -= gapBefore;
    draw(page, t, PW / 2, y - size, font, size, color, "center");
    y -= size + gapAfter;
  };

  const signOff = (closing) => {
    ensure(160);
    y -= 2;
    p(closing, { justify: false, after: 6 });
    paragraph([{ t: "For ", font: F.regular }, { t: organisation, font: F.semibold }], { justify: false, after: 4 });
    const sd = 80;
    const sh = (stamp.height / stamp.width) * sd;
    page.drawImage(stamp, { x: ML - 4, y: y - sh, width: sd, height: sh, opacity: 0.94 });
    y -= sh + 8;
    draw(page, (c.signatoryName || "Authorised Signatory").trim(), ML, y - 10, F.semibold, 10.5, C.ink);
    y -= 14;
    if (c.signatoryTitle) { draw(page, c.signatoryTitle.trim(), ML, y - 9, F.regular, 9, C.muted); y -= 12; }
    draw(page, organisation, ML, y - 9, F.regular, 9, C.teal);
    y -= 18;
  };

  // ── content ──
  newPage();
  const B = (t) => ({ t, font: F.semibold });
  const R = (t) => ({ t, font: F.regular });
  const name = String(c.name || "").trim();
  const first = firstName(name);
  const role = String(c.role || "").trim();
  const start = formatCertificateDate(c.start);
  const end = formatCertificateDate(c.end);
  const deptPhrase = c.department ? ` in the ${String(c.department).trim()} department` : "";

  if (kind === "offer") {
    const o = c.offer || {};
    const paid = o.stipendType === "paid" && formatStipend(o.stipendAmount);
    centered("Offer Letter", F.semibold, 18, C.deep, 4, 6);
    centered(`Subject: Offer of Internship – ${role}`, F.medium, 11, C.ink, 0, 18);
    paragraph([R("To,")], { justify: false, after: 0 });
    paragraph([B(name)], { justify: false, after: 10 });
    p(`Dear ${first},`, { justify: false });
    paragraph([
      R(`We are pleased to offer you an internship with `), B(organisation), R(` as ${article(role)} `), B(role), R(`${deptPhrase}. This letter sets out the terms of your internship. Please read them carefully before accepting.`),
    ]);

    heading("1. Position and Duration");
    const dur = durationText(c.start, c.end);
    paragraph([
      R(`You will join ${organisation} as ${article(role)} `), B(role), R(`${deptPhrase}${c.project ? `, working on ${String(c.project).trim()}` : ""}. The internship will run from `),
      B(start), R(" to "), B(end), R(dur ? ` (${dur}).` : "."),
    ]);

    if (paid) {
      heading("2. Stipend");
      paragraph([
        R("You will receive a monthly stipend of "), B(paid), R(", paid for the period you actively work on the internship and subject to applicable deductions. The internship does not create an employment relationship and does not guarantee future employment with "), R(`${organisation}.`),
      ]);
    } else {
      heading("2. Unpaid Internship");
      paragraph([
        R("This is an "), B("unpaid internship"), R(` offered for learning and practical training. You will not receive any stipend, salary, allowance or other benefits. The internship does not create an employment relationship and does not guarantee future employment with ${organisation}.`),
      ]);
    }

    heading("3. Working Arrangements");
    const mode = o.mode ? ` The internship will be ${o.mode === "On-site" ? "on-site" : o.mode.toLowerCase()}${o.mode === "Hybrid" ? " (partly on-site, partly remote)" : ""}.` : "";
    p(`Your tasks, working hours and mode of work will be shared by your reporting supervisor.${mode} You are expected to attend agreed meetings and keep the team updated on your progress.`);

    heading("4. Confidentiality");
    p(`You must keep confidential all information, files, source code, designs, account credentials and project details of ${organisation} and its clients that you access during the internship. You must not share, copy, publish or upload any of this material outside the company, during or after the internship, without prior written permission.`);

    heading("5. Your Personal Files and Projects");
    paragraph([R("You are "), B("not required to share"), R(` your personal files, academic work or any projects you created before or outside this internship with ${organisation}.`)]);

    heading("6. Intellectual Property");
    p("All work you create during the internship for the company or its clients, including code, designs and documents, belongs to the company or the respective client. You may mention your role and the technologies you used on your résumé, but you may not publish the work itself or any client details without written permission.");

    heading("7. Company Accounts and Materials");
    p(`Any accounts, access or materials given to you remain the property of ${organisation} and must be returned or deleted at the end of the internship, or earlier if requested.`);

    heading("8. Code of Conduct");
    p("You are expected to behave professionally and respectfully, follow your supervisor's reasonable instructions, and comply with applicable laws, including those relating to data protection and information technology.");

    heading("9. Termination");
    p(`Either party may end the internship by giving seven (7) days' written notice. ${organisation} may end the internship immediately in case of misconduct or a breach of these terms.`);

    heading("10. Certificate");
    paragraph([
      R("On successful completion, you will receive an internship certificate that can be verified online at "), B("brainlink.in/verify-certificate"),
      R(". A letter of recommendation may be issued at the company's discretion based on your performance."),
    ]);

    heading("11. Governing Law");
    p("These terms are governed by the laws of India, and the courts at Moradabad, Uttar Pradesh, shall have jurisdiction.");

    p("Please sign below to confirm that you accept this offer and its terms. We look forward to working with you.", { after: 4 });
    signOff("Warm regards,");

    // acceptance box
    const boxH = 84;
    ensure(boxH + 8);
    const top = y;
    page.drawRectangle({ x: ML, y: top - boxH, width: CW, height: boxH, color: C.tint, borderColor: C.hair, borderWidth: 0.6 });
    draw(page, "Acceptance by Intern", ML + 14, top - 20, F.semibold, 10, C.ink);
    const line = wrap([R("I, "), B(name), R(", have read and understood the terms of this offer and accept the internship.")], 9.5, CW - 28)[0] || [];
    let cx = ML + 14;
    for (const w of line) { if (!w.space) page.drawText(w.t, { x: cx, y: top - 38, size: 9.5, font: w.font, color: C.body }); cx += w.w; }
    draw(page, "Signature: ______________________", ML + 14, top - 66, F.regular, 9.5, C.body);
    draw(page, "Date: ______________________", ML + CW / 2 + 10, top - 66, F.regular, 9.5, C.body);
    y = top - boxH - 8;
  } else {
    const l = c.lor || {};
    centered("Letter of Recommendation", F.semibold, 18, C.deep, 4, 8);
    centered("TO WHOM IT MAY CONCERN", F.semibold, 10.5, C.ink, 0, 20);
    paragraph([
      R("I am pleased to recommend "), B(name), R(", who completed an internship at "), B(organisation), R(` as ${article(role)} `), B(role),
      R(`${deptPhrase} from `), B(`${start} to ${end}`), R(c.project ? `, working on ${String(c.project).trim()}.` : "."),
    ]);
    p((l.work || "").trim() || defaultLorWork(c));
    p((l.qualities || "").trim() || defaultLorQualities(c));
    const recommendFor = (l.recommendFor || "").trim() || defaultRecommendFor(c);
    p(`I recommend ${first} for ${recommendFor}, and I am confident ${first} will be a strong asset to any team.`);
    signOff("Sincerely,");
  }

  pages.forEach((pg, i) => footer(pg, i + 1, pages.length));
  return pdf.save();
}
