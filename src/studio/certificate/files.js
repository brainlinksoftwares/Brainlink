/**
 * Browser-side file generation for Studio: transparent QR codes and the
 * official certificate (.docx). Heavy libraries are loaded on demand.
 */
import bgLightUrl from "./assets/bg-light.png";
import { certificateVerifyUrl } from "../../utils/certificateFormat";
import { createCertificateDocument, certificateFileName, CERTIFICATE_THEMES } from "./buildCertificate";

export const QR_COLORS = [
  { id: "dark", label: "Dark teal-black", hex: "#0F2A2E", note: "Matches the official certificate" },
  { id: "black", label: "Black", hex: "#000000" },
  { id: "teal", label: "Brand teal", hex: "#0F766E" },
  { id: "white", label: "White", hex: "#FFFFFF", note: "For dark backgrounds — some older scanner apps can't read light-on-dark codes" },
];

const TRANSPARENT = "#00000000";
const qrOptions = (hex) => ({ errorCorrectionLevel: "M", margin: 2, color: { dark: hex, light: TRANSPARENT } });

async function qrcode() {
  return (await import("qrcode")).default;
}

/** Transparent PNG data URL (for previews and downloads). */
export async function qrPngDataUrl(slug, hex = QR_COLORS[0].hex, width = 1200) {
  return (await qrcode()).toDataURL(certificateVerifyUrl(slug), { ...qrOptions(hex), width });
}

/** Transparent SVG markup (vector: stays sharp at any size in Word). */
export async function qrSvg(slug, hex = QR_COLORS[0].hex) {
  return (await qrcode()).toString(certificateVerifyUrl(slug), { ...qrOptions(hex), type: "svg" });
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const dataUrlToBytes = (dataUrl) => Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));

export async function downloadQr(cert, format, hex) {
  const base = `${cert.id} - QR`;
  if (format === "svg") {
    saveBlob(new Blob([await qrSvg(cert.id, hex)], { type: "image/svg+xml" }), `${base}.svg`);
  } else {
    saveBlob(new Blob([dataUrlToBytes(await qrPngDataUrl(cert.id, hex))], { type: "image/png" }), `${base}.png`);
  }
}

let backgroundBytes = null;
async function lightBackground() {
  if (!backgroundBytes) {
    const res = await fetch(bgLightUrl);
    if (!res.ok) throw new Error("Could not load the certificate artwork.");
    backgroundBytes = new Uint8Array(await res.arrayBuffer());
  }
  return backgroundBytes;
}

/** Builds the official (light) certificate for a record and downloads it as .docx. */
export async function downloadCertificateDocx(cert) {
  const [{ Packer }, background, qrDataUrl] = await Promise.all([
    import("docx"),
    lightBackground(),
    qrPngDataUrl(cert.id, CERTIFICATE_THEMES.light.qrDark, 600),
  ]);
  const doc = createCertificateDocument(
    {
      id: cert.id, name: cert.name, role: cert.role, department: cert.department, project: cert.project,
      start: cert.start, end: cert.end, issue: cert.issue, verifyUrl: certificateVerifyUrl(cert.id),
    },
    { background, qrPng: dataUrlToBytes(qrDataUrl) },
    "light"
  );
  saveBlob(await Packer.toBlob(doc), `${certificateFileName(cert.id, cert.name)}.docx`);
}
