/**
 * The official Brainlink Softwares internship certificate, as a PDF.
 *
 * Shared by the Studio portal (built in the browser) and
 * scripts/certificates/issue.js (built in Node). Environment-agnostic: the
 * caller passes fonts and images as bytes.
 *
 * Design: formal and minimal — ivory page, fine double rule border with small
 * corner diamonds, Outfit for all text and Great Vibes script for the
 * recipient's name, a vector QR code to that certificate's verification page,
 * the authorised signatory's stamp and (optionally) signature. Fonts are
 * embedded (subset), so it looks identical on every device.
 *
 * The stamp and signature are NOT bundled with the app: Studio fetches them
 * from the authenticated API at generation time (see api/studio/assets.js).
 */
import {
  PDFDocument, rgb, degrees, pushGraphicsState, popGraphicsState, setCharacterSpacing,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";

const W = 841.89; // A4 landscape, points
const H = 595.28;

const hex = (h) => {
  const n = parseInt(h.replace("#", ""), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const C = {
  paper: hex("#FDFCF8"),
  ink: hex("#0F2A2E"),
  body: hex("#33474A"),
  muted: hex("#6E8583"),
  teal: hex("#0F766E"),
  rule: hex("#0F4C47"),
  hair: hex("#9FC7C1"),
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-09-05" → "5 September 2026" (no timezone shifts). */
export function formatCertificateDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ""));
  if (!m) return String(isoDate || "");
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function certificateFileName(id, name) {
  return `${id} - ${String(name).replace(/[\\/:*?"<>|]/g, "").trim()}`;
}

const article = (word) => (/^[aeiou]/i.test(String(word || "").trim()) ? "an" : "a");

/**
 * @param {object} c
 * @param {string} c.id
 * @param {string} c.verifyUrl
 * @param {string} c.name
 * @param {string} c.role
 * @param {string} [c.department]
 * @param {string} [c.project]
 * @param {string} c.start  YYYY-MM-DD
 * @param {string} c.end
 * @param {string} c.issue
 * @param {string} [c.expiry]
 * @param {string} [c.title]          default "Certificate of Internship"
 * @param {string} [c.organisation]   default "Brainlink Softwares"
 * @param {string} [c.signatoryName]
 * @param {string} [c.signatoryTitle]
 * @param {object} a assets
 * @param {{light,regular,medium,semibold,script}} a.fonts  TTF bytes
 * @param {Uint8Array} a.logo        PNG
 * @param {{bytes: Uint8Array, type: "png"|"jpg"}} [a.stamp]
 * @param {{bytes: Uint8Array, type: "png"|"jpg"}} [a.signature]
 * @returns {Promise<Uint8Array>} PDF bytes
 */
export async function buildCertificatePdf(c, a) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const organisation = (c.organisation || "Brainlink Softwares").trim();
  pdf.setTitle(`${c.title || "Certificate of Internship"} — ${c.name}`);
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
    // Great Vibes loses glyphs when subset by fontkit, so embed it whole.
    script: await pdf.embedFont(a.fonts.script, { subset: false }),
  };
  const embedImage = (img) => (img.type === "jpg" ? pdf.embedJpg(img.bytes) : pdf.embedPng(img.bytes));
  const logo = await pdf.embedPng(a.logo);
  const stamp = a.stamp ? await embedImage(a.stamp) : null;
  const signature = a.signature ? await embedImage(a.signature) : null;

  const page = pdf.addPage([W, H]);

  // ── helpers ──
  const widthOf = (text, font, size, spacing = 0) => font.widthOfTextAtSize(text, size) + spacing * Math.max(0, [...text].length - 1);
  const text = (t, { x, y, font, size, color = C.ink, spacing = 0, align = "left", opacity }) => {
    const w = widthOf(t, font, size, spacing);
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    if (spacing) page.pushOperators(pushGraphicsState(), setCharacterSpacing(spacing));
    page.drawText(t, { x: left, y, font, size, color, opacity });
    if (spacing) page.pushOperators(popGraphicsState());
    return w;
  };
  const fit = (t, font, max, size, min) => {
    let s = size;
    while (s > min && font.widthOfTextAtSize(t, s) > max) s -= 0.5;
    return s;
  };
  const diamond = (cx, cy, r, color) =>
    page.drawSvgPath(`M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`, { x: cx, y: cy, color, borderWidth: 0 });

  /** Centered rich text: runs = [{ t, font }], wrapped to maxWidth. Returns y below last line. */
  const paragraph = (runs, { y, size, maxWidth, lineHeight, color }) => {
    const words = [];
    for (const r of runs) {
      for (const part of r.t.split(/(\s+)/)) if (part) words.push({ t: part, font: r.font, space: /^\s+$/.test(part) });
    }
    const lines = [[]];
    let lw = 0;
    for (const w of words) {
      const ww = w.font.widthOfTextAtSize(w.space ? " " : w.t, size);
      if (!w.space && lw + ww > maxWidth && lines[lines.length - 1].length) {
        while (lines[lines.length - 1].length && lines[lines.length - 1][lines[lines.length - 1].length - 1].space) lines[lines.length - 1].pop();
        lines.push([]);
        lw = 0;
      }
      if (w.space && !lines[lines.length - 1].length) continue;
      lines[lines.length - 1].push({ ...w, t: w.space ? " " : w.t, w: ww });
      lw += ww;
    }
    let cy = y;
    for (const line of lines) {
      const total = line.reduce((s, w) => s + w.w, 0);
      let x = W / 2 - total / 2;
      for (const w of line) {
        if (!w.space) page.drawText(w.t, { x, y: cy, size, font: w.font, color });
        x += w.w;
      }
      cy -= lineHeight;
    }
    return cy;
  };

  /**
   * Draws text centred at cx with the font's kerning applied (pdf-lib itself
   * ignores kerning, which leaves visible gaps in script fonts). Falls back
   * to plain drawing if the glyphs don't map 1:1 to characters.
   */
  const drawKerned = (t, { cx, y, font, size, color }) => {
    const chars = [...t];
    let positions = null;
    try {
      const fk = font.embedder.font;
      const run = fk.layout(t, { liga: false, clig: false, dlig: false, calt: false, rlig: false, kern: true });
      if (run.glyphs.length === chars.length) {
        const scale = size / fk.unitsPerEm;
        positions = run.positions.map((p) => ({ dx: p.xOffset * scale, adv: p.xAdvance * scale }));
      }
    } catch {
      positions = null;
    }
    if (!positions) {
      const w = font.widthOfTextAtSize(t, size);
      page.drawText(t, { x: cx - w / 2, y, font, size, color });
      return w;
    }
    const total = positions.reduce((s, p) => s + p.adv, 0);
    let x = cx - total / 2;
    chars.forEach((ch, k) => {
      if (ch.trim()) page.drawText(ch, { x: x + positions[k].dx, y, font, size, color });
      x += positions[k].adv;
    });
    return total;
  };

  // ── paper + border ──
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.paper });
  const o = 24, i = 31;
  page.drawRectangle({ x: o, y: o, width: W - 2 * o, height: H - 2 * o, borderColor: C.rule, borderWidth: 1.4 });
  page.drawRectangle({ x: i, y: i, width: W - 2 * i, height: H - 2 * i, borderColor: C.hair, borderWidth: 0.6 });
  for (const [x, y] of [[i, i], [W - i, i], [i, H - i], [W - i, H - i]]) diamond(x, y, 4.2, C.rule);

  // faint logo watermark
  const wm = 230;
  page.drawImage(logo, { x: W / 2 - wm / 2, y: H / 2 - wm / 2 - 18, width: wm, height: wm, opacity: 0.035 });

  // ── header ──
  const logoSize = 36;
  page.drawImage(logo, { x: W / 2 - logoSize / 2, y: H - 92, width: logoSize, height: logoSize });
  text("BRAINLINK SOFTWARES", { x: W / 2, y: H - 108, font: F.semibold, size: 10, color: C.teal, spacing: 3.6, align: "center" });
  text("MSME REGISTERED  ·  UDYAM-UP-59-0113622", { x: W / 2, y: H - 120, font: F.light, size: 6.6, color: C.muted, spacing: 1.4, align: "center" });

  // ── title ──
  const title = (c.title || "Certificate of Internship").trim();
  const m = /^certificate\s+(of\s+.+)$/i.exec(title);
  const big = (m ? "Certificate" : title).toUpperCase();
  const bigSize = fit(big, F.semibold, 560, 33, 18);
  text(big, { x: W / 2, y: H - 165, font: F.semibold, size: bigSize, color: C.ink, spacing: big.length > 14 ? 4 : 9, align: "center" });
  if (m) text(m[1].toUpperCase(), { x: W / 2, y: H - 184, font: F.medium, size: 11, color: C.teal, spacing: 6, align: "center" });

  // divider
  const dy = H - 200;
  page.drawLine({ start: { x: W / 2 - 70, y: dy }, end: { x: W / 2 - 9, y: dy }, thickness: 0.6, color: C.hair });
  page.drawLine({ start: { x: W / 2 + 9, y: dy }, end: { x: W / 2 + 70, y: dy }, thickness: 0.6, color: C.hair });
  diamond(W / 2, dy, 3, C.teal);

  // ── recipient ──
  text("This is to certify that", { x: W / 2, y: H - 232, font: F.light, size: 11.5, color: C.muted, align: "center" });
  const name = String(c.name || "").trim();
  const nameSize = fit(name, F.script, 600, 50, 26);
  const nameWidth = drawKerned(name, { cx: W / 2, y: H - 284, font: F.script, size: nameSize, color: C.ink });
  const under = Math.max(190, nameWidth / 2 + 24);
  page.drawLine({ start: { x: W / 2 - under, y: H - 298 }, end: { x: W / 2 + under, y: H - 298 }, thickness: 0.6, color: C.hair });

  // ── body ──
  const B = F.medium;
  const R = F.regular;
  const runs = [
    { t: `has successfully completed an internship at ${organisation} as ${article(c.role)} `, font: R },
    { t: String(c.role).trim(), font: B },
  ];
  if (c.department) runs.push({ t: " in the ", font: R }, { t: String(c.department).trim(), font: B }, { t: " department", font: R });
  runs.push(
    { t: " from ", font: R }, { t: formatCertificateDate(c.start), font: B },
    { t: " to ", font: R }, { t: formatCertificateDate(c.end), font: B }
  );
  if (c.project) runs.push({ t: ", working on ", font: R }, { t: String(c.project).trim(), font: B });
  runs.push({ t: ".", font: R });
  const after = paragraph(runs, { y: H - 328, size: 11.5, maxWidth: 560, lineHeight: 18.5, color: C.body });
  paragraph(
    [{ t: "We appreciate the dedication and professionalism shown throughout the internship and wish every success in the journey ahead.", font: F.light }],
    { y: after - 6, size: 9.5, maxWidth: 640, lineHeight: 14, color: C.muted }
  );

  // ── footer row ──
  const baseY = 70;
  // left: dates + credential ID
  const lx = 78;
  const label = (t, y) => text(t, { x: lx, y, font: F.semibold, size: 6.3, color: C.muted, spacing: 1.6 });
  const value = (t, y, color = C.ink) => text(t, { x: lx, y, font: F.medium, size: 10, color });
  let ly = baseY + (c.expiry ? 74 : 50);
  label("DATE OF ISSUE", ly); value(formatCertificateDate(c.issue), ly - 13);
  if (c.expiry) { ly -= 26; label("VALID UNTIL", ly); value(formatCertificateDate(c.expiry), ly - 13); }
  ly -= 26; label("CREDENTIAL ID", ly); value(c.id, ly - 13, C.teal);

  // centre: vector QR to this certificate's verification page
  const qr = QRCode.create(c.verifyUrl, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const qs = 60;
  const cell = qs / n;
  const qx = W / 2 - qs / 2;
  const qy = baseY + 14;
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (qr.modules.get(r, col)) page.drawRectangle({ x: qx + col * cell, y: qy + (n - 1 - r) * cell, width: cell + 0.02, height: cell + 0.02, color: C.ink });
    }
  }
  text("Scan to verify", { x: W / 2, y: baseY + 3, font: F.regular, size: 6.5, color: C.muted, align: "center" });
  text("brainlink.in/verify-certificate", { x: W / 2, y: baseY - 6, font: F.regular, size: 6.5, color: C.teal, align: "center" });

  // right: signature, stamp, signatory
  const rx = W - 78;
  const lineW = 170;
  const lineY = baseY + 26;
  if (signature) {
    const sh = 34;
    const sw = Math.min(150, (signature.width / signature.height) * sh);
    page.drawImage(signature, { x: rx - lineW / 2 - sw / 2, y: lineY + 2, width: sw, height: sh });
  }
  if (stamp) {
    // Pressed across the signature line, like a real rubber stamp.
    const sd = 80;
    const theta = (-10 * Math.PI) / 180;
    const cx = rx - lineW + 4;
    const cy = lineY + 20;
    page.drawImage(stamp, {
      x: cx - (sd / 2) * Math.cos(theta) + (sd / 2) * Math.sin(theta),
      y: cy - (sd / 2) * Math.sin(theta) - (sd / 2) * Math.cos(theta),
      width: sd, height: sd, rotate: degrees(-10), opacity: 0.88,
    });
  }
  page.drawLine({ start: { x: rx - lineW, y: lineY }, end: { x: rx, y: lineY }, thickness: 0.7, color: C.body });
  const sigName = (c.signatoryName || "Authorised Signatory").trim();
  text(sigName, { x: rx - lineW / 2, y: lineY - 14, font: F.semibold, size: 10, color: C.ink, align: "center" });
  let sy = lineY - 26;
  if (c.signatoryTitle) { text(c.signatoryTitle.trim(), { x: rx - lineW / 2, y: sy, font: F.regular, size: 8.2, color: C.muted, align: "center" }); sy -= 11; }
  text(organisation, { x: rx - lineW / 2, y: sy, font: F.regular, size: 8.2, color: C.teal, align: "center" });

  return pdf.save();
}
