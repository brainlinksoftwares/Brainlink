import { handle, requireUser, sql, readBody, HttpError } from "./_auth.js";

/**
 * Private Studio assets: the authorised signatory's stamp, and
 * the default signatory details. Stored in the database (not in the public
 * repository or app bundle) and served only to signed-in Studio users, with
 * no caching, so the stamp never has a public URL.
 *
 *   GET                 → { stamp: {mime, updated_at, updated_by} | null, defaults: {...} }
 *   GET ?key=stamp      → { key, mime, data (base64) }
 *   PUT { key: "stamp", mime, data }   (owners)  — data: base64 PNG/JPEG ≤ 1.5 MB
 *   PUT { key: "defaults", value: { signatoryName, signatoryTitle, organisation, driveFolderId } }  (owners)
 *   DELETE ?key=stamp   (owners)
 */
const IMAGE_KEYS = ["stamp"];
const MIMES = ["image/png", "image/jpeg"];
const MAX_BASE64 = 2_000_000; // ≈1.5 MB of image data

const clean = (v, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export default handle(async (req, res) => {
  const user = await requireUser(req);
  const key = String(req.query.key || "");

  if (req.method === "GET") {
    if (key) {
      if (!IMAGE_KEYS.includes(key)) throw new HttpError(400, "Unknown asset.");
      const rows = await sql`SELECT key, mime, data FROM studio_assets WHERE key = ${key}`;
      if (!rows.length) throw new HttpError(404, "Not uploaded yet.");
      return res.status(200).json(rows[0]);
    }
    const rows = await sql`SELECT key, mime, updated_by, updated_at, CASE WHEN key = 'defaults' THEN data END AS data FROM studio_assets`;
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    const meta = (k) => (by[k] ? { mime: by[k].mime, updated_by: by[k].updated_by, updated_at: by[k].updated_at } : null);
    let defaults = {};
    try { defaults = by.defaults ? JSON.parse(by.defaults.data) : {}; } catch { defaults = {}; }
    return res.status(200).json({ stamp: meta("stamp"), defaults });
  }

  if (user.role !== "owner") throw new HttpError(403, "Only owners can change the stamp or signatory details.");

  if (req.method === "PUT") {
    const b = readBody(req);
    if (b.key === "defaults") {
      const value = {
        signatoryName: clean(b.value?.signatoryName),
        signatoryTitle: clean(b.value?.signatoryTitle),
        organisation: clean(b.value?.organisation) || "Brainlink Softwares",
        driveFolderId: /^[A-Za-z0-9_-]{10,200}$/.test(String(b.value?.driveFolderId || "")) ? b.value.driveFolderId : "",
      };
      await sql`
        INSERT INTO studio_assets (key, mime, data, updated_by) VALUES ('defaults', 'application/json', ${JSON.stringify(value)}, ${user.email})
        ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()`;
      return res.status(200).json({ defaults: value });
    }
    if (!IMAGE_KEYS.includes(b.key)) throw new HttpError(400, "Unknown asset.");
    if (!MIMES.includes(b.mime)) throw new HttpError(400, "Upload a PNG or JPEG image.");
    const data = String(b.data || "");
    if (!data || data.length > MAX_BASE64 || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new HttpError(400, "The image is too large or invalid (max 1.5 MB).");
    await sql`
      INSERT INTO studio_assets (key, mime, data, updated_by) VALUES (${b.key}, ${b.mime}, ${data}, ${user.email})
      ON CONFLICT (key) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()`;
    return res.status(200).json({ key: b.key });
  }

  if (req.method === "DELETE") {
    if (!IMAGE_KEYS.includes(key)) throw new HttpError(400, "Unknown asset.");
    await sql`DELETE FROM studio_assets WHERE key = ${key}`;
    return res.status(200).json({ key });
  }

  return res.status(405).json({ error: "Method not allowed" });
});
