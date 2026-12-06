/**
 * Browser-side file generation for Studio: the official certificate PDF and
 * transparent QR codes. Heavy libraries load on demand.
 *
 * The signatory stamp is fetched from the authenticated API at
 * generation time — they are not part of the app bundle or repository.
 */
import outfitLight from "./fonts/Outfit-Light.ttf";
import outfitRegular from "./fonts/Outfit-Regular.ttf";
import outfitMedium from "./fonts/Outfit-Medium.ttf";
import outfitSemiBold from "./fonts/Outfit-SemiBold.ttf";
import playfair from "./fonts/PlayfairDisplay-SemiBold.ttf";
import logoUrl from "../../assets/logo/logo.png";
import { api } from "../api";
import { certificateVerifyUrl } from "../../utils/certificateFormat";
import { certificateFileName } from "./certificatePdf";

export { certificateFileName };

export const QR_COLORS = [
  { id: "dark", label: "Dark teal-black", hex: "#0F2A2E", note: "Matches the official certificate" },
  { id: "black", label: "Black", hex: "#000000" },
  { id: "teal", label: "Brand teal", hex: "#0F766E" },
  { id: "white", label: "White", hex: "#FFFFFF", note: "For dark backgrounds — some older scanner apps can't read light-on-dark codes" },
];

const TRANSPARENT = "#00000000";
const qrOptions = (hex) => ({ errorCorrectionLevel: "M", margin: 2, color: { dark: hex, light: TRANSPARENT } });
const qrcode = async () => (await import("qrcode")).default;

/** Transparent PNG data URL (for previews and downloads). */
export async function qrPngDataUrl(slug, hex = QR_COLORS[0].hex, width = 1200) {
  return (await qrcode()).toDataURL(certificateVerifyUrl(slug), { ...qrOptions(hex), width });
}

/** Transparent SVG markup (vector: stays sharp at any size in Word). */
export async function qrSvg(slug, hex = QR_COLORS[0].hex) {
  return (await qrcode()).toString(certificateVerifyUrl(slug), { ...qrOptions(hex), type: "svg" });
}

export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const base64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const dataUrlToBytes = (dataUrl) => base64ToBytes(dataUrl.split(",")[1]);

export async function downloadQr(cert, format, hex) {
  const base = `${cert.id} - QR`;
  if (format === "svg") saveBlob(new Blob([await qrSvg(cert.id, hex)], { type: "image/svg+xml" }), `${base}.svg`);
  else saveBlob(new Blob([dataUrlToBytes(await qrPngDataUrl(cert.id, hex))], { type: "image/png" }), `${base}.png`);
}

// ── certificate PDF ─────────────────────────────────────

let staticAssets = null;
async function loadStaticAssets() {
  if (!staticAssets) {
    const get = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Could not load certificate fonts.");
      return new Uint8Array(await res.arrayBuffer());
    };
    staticAssets = Promise.all([outfitLight, outfitRegular, outfitMedium, outfitSemiBold, playfair, logoUrl].map(get))
      .then(([light, regular, medium, semibold, serif, logo]) => ({ fonts: { light, regular, medium, semibold, serif }, logo }))
      .catch((e) => { staticAssets = null; throw e; });
  }
  return staticAssets;
}

// Private images are cached in memory only for this page session.
const privateCache = {};
async function privateImage(key) {
  if (!(key in privateCache)) {
    privateCache[key] = api(`assets?key=${key}`)
      .then((a) => ({ bytes: base64ToBytes(a.data), type: a.mime === "image/jpeg" ? "jpg" : "png" }))
      .catch((e) => {
        delete privateCache[key];
        if (e.status === 404) return null;
        throw e;
      });
  }
  return privateCache[key];
}
export function forgetPrivateImages() {
  for (const k of Object.keys(privateCache)) delete privateCache[k];
}

export class MissingStampError extends Error {}

/** Builds the official certificate PDF for a record. Requires the uploaded stamp. */
export async function buildCertificatePdfBytes(cert) {
  const [{ buildCertificatePdf }, base, stamp] = await Promise.all([
    import("./certificatePdf"),
    loadStaticAssets(),
    privateImage("stamp"),
  ]);
  if (!stamp) throw new MissingStampError("The authorised signatory stamp hasn't been uploaded yet. An owner can upload it in Settings.");
  return buildCertificatePdf(
    {
      id: cert.id,
      verifyUrl: certificateVerifyUrl(cert.id),
      name: cert.name,
      role: cert.role,
      department: cert.department,
      project: cert.project,
      start: cert.start,
      end: cert.end,
      issue: cert.issue,
      expiry: cert.expiry,
      title: cert.title,
      organisation: cert.organisation,
      signatoryName: cert.signatoryName,
      signatoryTitle: cert.signatoryTitle,
    },
    { ...base, stamp }
  );
}

export function downloadPdfBytes(bytes, cert) {
  saveBlob(new Blob([bytes], { type: "application/pdf" }), `${certificateFileName(cert.id, cert.name)}.pdf`);
}

// ── offer letter / letter of recommendation ─────────────

/**
 * Builds the offer letter ("offer") or letter of recommendation ("lor") PDF
 * for a record, with its saved letter details. Requires the uploaded stamp.
 */
export async function buildLetterPdfBytes(kind, cert) {
  const [{ buildLetterPdf }, base, stamp] = await Promise.all([
    import("./letterPdf"),
    loadStaticAssets(),
    privateImage("stamp"),
  ]);
  if (!stamp) throw new MissingStampError("The authorised signatory stamp hasn't been uploaded yet. An owner can upload it in Settings.");
  return buildLetterPdf(
    kind,
    {
      id: cert.id,
      verifyUrl: certificateVerifyUrl(cert.id),
      name: cert.name,
      role: cert.role,
      department: cert.department,
      project: cert.project,
      start: cert.start,
      end: cert.end,
      issue: cert.issue,
      organisation: cert.organisation,
      signatoryName: cert.signatoryName,
      signatoryTitle: cert.signatoryTitle,
      offer: cert.documents?.offer || {},
      lor: cert.documents?.lor || {},
    },
    { fonts: base.fonts, logo: base.logo, stamp }
  );
}

export async function downloadLetter(kind, cert) {
  const { letterFileName } = await import("./letterPdf");
  const bytes = await buildLetterPdfBytes(kind, cert);
  saveBlob(new Blob([bytes], { type: "application/pdf" }), `${letterFileName(kind, cert.id, cert.name)}.pdf`);
}
