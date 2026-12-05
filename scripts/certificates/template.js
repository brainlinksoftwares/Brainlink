/**
 * Builds one internship certificate as a .docx Buffer.
 *
 * Layout: A4 landscape. The artwork (glows, grid, glass panel, corner
 * brackets, orbit rings, BRAINLINK wordmark, logo tile) is a full-page image
 * behind the text — see assets/make-background-*.py to regenerate it.
 * All text stays editable in Word. Font is Arial so it renders the same on
 * Windows, Mac, phones and Google Docs.
 */
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType,
  BorderStyle, PageOrientation, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom,
  TextWrappingType, VerticalAlign,
} = require("docx");

const THEMES = {
  light: { bg: "bg-light.png", text: "0F2A2E", muted: "4F6367", muted2: "7D8F92", teal: "0F766E", name: "0F766E", field: "0E7490" },
  dark: { bg: "bg-dark.png", text: "E8F3F2", muted: "9DB2B0", muted2: "6E8583", teal: "2DD4BF", name: "5EEAD4", field: "67E8F9" },
};

const FONT = "Arial";
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const PAGE_W = 16838, MARGIN_X = 1700;
const COLS = [5100, 3238, 5100]; // sums to PAGE_W - 2 * MARGIN_X

/**
 * @param {object} c  certificate data
 * @param {string} c.id           e.g. BLS-CERT-INT-SEP261001
 * @param {string} c.name
 * @param {string} c.role
 * @param {string} c.department
 * @param {string} c.project
 * @param {string} c.startText    formatted date, e.g. "1 June 2026"
 * @param {string} c.endText
 * @param {string} c.issueText
 * @param {string} c.verifyUrl
 * @param {Buffer} qrPng          QR code image for verifyUrl
 * @param {"light"|"dark"} themeName
 */
async function buildCertificateDocx(c, qrPng, themeName = "light") {
  const T = THEMES[themeName] || THEMES.light;
  const run = (text, o = {}) => new TextRun({ text, font: FONT, size: o.size || 24, color: o.color || T.text, bold: o.bold, italics: o.italics, characterSpacing: o.spacing });
  const field = (text, o = {}) => run(text, { color: T.field, bold: true, ...o });
  const para = (children, o = {}) => new Paragraph({
    alignment: o.align || AlignmentType.CENTER,
    spacing: { before: o.before || 0, after: o.after || 0, line: o.line },
    indent: o.indent, border: o.border, children,
  });
  const cell = (i, children) => new TableCell({
    width: { size: COLS[i], type: WidthType.DXA },
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE },
    verticalAlign: VerticalAlign.BOTTOM, children,
  });

  // Keep long names on one line.
  const nameSize = c.name.length > 36 ? 44 : c.name.length > 28 ? 54 : 64;

  const background = new ImageRun({
    type: "png",
    data: fs.readFileSync(path.join(__dirname, "assets", T.bg)),
    transformation: { width: 1123, height: 794 },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
      behindDocument: true, allowOverlap: true, lockAnchor: true,
      wrap: { type: TextWrappingType.NONE },
    },
    altText: { title: "Certificate background", description: "Brainlink Softwares certificate artwork", name: "background" },
  });
  const qr = new ImageRun({
    type: "png", data: qrPng, transformation: { width: 92, height: 92 },
    altText: { title: "Verification QR code", description: c.verifyUrl, name: "qr" },
  });

  const label = (text, before = 0) => para([run(text, { size: 14, color: T.muted2, spacing: 40, bold: true })], { align: AlignmentType.LEFT, before });

  const doc = new Document({
    creator: "Brainlink Softwares",
    title: `Certificate of Internship — ${c.name}`,
    subject: c.id,
    styles: { default: { document: { run: { font: FONT, size: 24, color: T.text } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
          margin: { top: 2480, bottom: 900, left: MARGIN_X, right: MARGIN_X, header: 0, footer: 0 },
        },
      },
      children: [
        para([background, run("BRAINLINK SOFTWARES", { size: 22, color: T.teal, spacing: 120, bold: true })]),
        para([run("MSME REGISTERED  ·  UDYAM-UP-59-0113622", { size: 14, color: T.muted2, spacing: 60 })], { before: 60 }),

        para([run("CERTIFICATE OF INTERNSHIP", { size: 56, spacing: 80, bold: true })], { before: 300 }),
        para([], { before: 120, indent: { left: 5900, right: 5900 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: T.teal, space: 1 } } }),

        para([run("This is to certify that", { color: T.muted, italics: true })], { before: 320 }),
        para([run(c.name, { size: nameSize, color: T.name, bold: true })], { before: 120 }),

        para([
          run("has successfully completed an internship at Brainlink Softwares as a "),
          field(c.role), run(" in the "), field(c.department), run(" team from "),
          field(c.startText), run(" to "), field(c.endText),
          ...(c.project ? [run(", working on "), field(c.project)] : []),
          run("."),
        ], { before: 300, line: 380, indent: { left: 900, right: 900 } }),
        para([run("We appreciate the dedication and contribution shown during the internship and wish every success ahead.", { size: 21, color: T.muted })],
          { before: 140, after: 560, line: 320, indent: { left: 1200, right: 1200 } }),

        new Table({
          width: { size: PAGE_W - 2 * MARGIN_X, type: WidthType.DXA },
          columnWidths: COLS,
          borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
          rows: [new TableRow({ children: [
            cell(0, [
              label("ISSUE DATE"),
              para([field(c.issueText, { size: 22 })], { align: AlignmentType.LEFT, before: 40 }),
              label("CREDENTIAL ID", 160),
              para([field(c.id, { size: 22 })], { align: AlignmentType.LEFT, before: 40 }),
            ]),
            cell(1, [
              para([qr]),
              para([run("Scan to verify", { size: 14, color: T.muted2 })], { before: 40 }),
              para([run("brainlink.in/verify-certificate", { size: 14, color: T.teal })]),
            ]),
            cell(2, [
              para([run(" ", { size: 22 })], { align: AlignmentType.RIGHT, indent: { left: 1700 }, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: T.muted, space: 4 } } }),
              para([run("Authorised Signatory", { size: 20, bold: true })], { align: AlignmentType.RIGHT, before: 100 }),
              para([run("Brainlink Softwares", { size: 18, color: T.teal })], { align: AlignmentType.RIGHT, before: 20 }),
            ]),
          ] })],
        }),
      ],
    }],
  });

  return Packer.toBuffer(doc);
}

module.exports = { buildCertificateDocx, THEMES };
