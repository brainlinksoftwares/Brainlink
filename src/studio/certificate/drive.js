/**
 * Google Drive links for certificate PDFs.
 *
 * Studio does not upload anything to Drive. The PDF is generated and
 * downloaded; a team member uploads it to the certificates folder by hand,
 * shares it as "Anyone with the link → Viewer", and pastes the file link into
 * Studio. That link is shown (and the PDF previewed) on the verification page.
 */

export const DEFAULT_DRIVE_FOLDER_ID = "1Pwz0d17iEdm8DMGUHuYLVR6N6vGR8dqT";

/** Accepts a folder link (…/folders/<id>) or a bare ID. */
export function parseFolderId(input) {
  const v = String(input || "").trim();
  const m = /\/folders\/([A-Za-z0-9_-]{10,200})/.exec(v) || /^([A-Za-z0-9_-]{10,200})$/.exec(v);
  return m ? m[1] : null;
}

export const driveFolderUrl = (folderId) => `https://drive.google.com/drive/folders/${folderId || DEFAULT_DRIVE_FOLDER_ID}`;

/**
 * File ID from a Google Drive file link (…/file/d/<id>/view?usp=sharing,
 * …/open?id=<id>, …/uc?id=<id>), or null. Mirrors the server's check.
 */
export function driveFileIdFromLink(input) {
  try {
    const u = new URL(String(input || "").trim());
    if (u.protocol !== "https:" || u.hostname !== "drive.google.com") return null;
    const id = /^\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,200})(?:\/|$)/.exec(u.pathname)?.[1]
      || (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get("id") : null);
    return id && /^[A-Za-z0-9_-]{10,200}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const isDriveFolderLink = (input) => /drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\//.test(String(input || ""));
