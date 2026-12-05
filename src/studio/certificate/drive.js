/**
 * Google Drive upload for certificate PDFs (browser, Drive REST API v3).
 *
 * Files go to a "Brainlink Internship Certificates" folder in the signed-in
 * person's Drive and are shared as "anyone with the link can view", so the
 * link can be shown on the public verification page. Uses the drive.file
 * scope: the app can only see and change files it created itself.
 */
import { forgetDriveToken } from "../auth";

const FOLDER_NAME = "Brainlink Internship Certificates";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

export class DriveError extends Error {}

async function drive(token, url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
  if (res.status === 401) {
    forgetDriveToken();
    throw new DriveError("Google Drive access has expired. Click “Upload to Drive” to reconnect.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const reason = body?.error?.errors?.[0]?.reason || body?.error?.status || "";
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason) || /has not been used|is disabled/i.test(body?.error?.message || "")) {
      throw new DriveError("The Google Drive API is not enabled for this project yet (Google Cloud console → APIs & Services → enable “Google Drive API”).");
    }
    throw new DriveError(body?.error?.message || `Google Drive request failed (${res.status}).`);
  }
  return res.status === 204 ? null : res.json();
}

export const driveFileId = (url) => /\/file\/d\/([A-Za-z0-9_-]+)/.exec(url || "")?.[1] || null;
const viewUrl = (id) => `https://drive.google.com/file/d/${id}/view`;

async function folderId(token, email) {
  const key = `bl_drive_folder_${email}`;
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      const f = await drive(token, `${API}/files/${saved}?fields=id,trashed`);
      if (f && !f.trashed) return saved;
    } catch (e) {
      if (e.message.includes("expired") || e.message.includes("not enabled")) throw e;
    }
  }
  const created = await drive(token, `${API}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  localStorage.setItem(key, created.id);
  return created.id;
}

/**
 * Uploads (or replaces) a certificate PDF and returns its public view link.
 * If existingUrl points at a file this app created, its content is replaced so
 * the link stays the same; otherwise a new file is created.
 */
export async function uploadCertificatePdf(token, { pdfBytes, fileName, email, certificateId, existingUrl }) {
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const existing = driveFileId(existingUrl);
  if (existing) {
    try {
      await drive(token, `${UPLOAD}/files/${existing}?uploadType=media&fields=id`, { method: "PATCH", headers: { "Content-Type": "application/pdf" }, body: blob });
      return viewUrl(existing);
    } catch (e) {
      if (e.message.includes("expired") || e.message.includes("not enabled")) throw e;
      // Not ours / gone — fall through and create a new file.
    }
  }

  const parent = await folderId(token, email);
  const metadata = {
    name: `${fileName}.pdf`,
    mimeType: "application/pdf",
    parents: [parent],
    description: `Brainlink Softwares certificate ${certificateId}. Verify: https://www.brainlink.in/verify-certificate/${certificateId}`,
  };
  const boundary = `bl${Math.random().toString(36).slice(2)}`;
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`,
  ]);
  const file = await drive(token, `${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  await drive(token, `${API}/files/${file.id}/permissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
  return viewUrl(file.id);
}

/** Best-effort delete of an app-created Drive file. Returns true if deleted. */
export async function deleteDriveFile(token, url) {
  const id = driveFileId(url);
  if (!token || !id) return false;
  try {
    await drive(token, `${API}/files/${id}`, { method: "DELETE" });
    return true;
  } catch {
    return false;
  }
}
