import { handle, requireUser, sql, ownerEmails, normalizeEmail, isEmail, readBody, HttpError } from "./_auth.js";

/**
 * Access list (owners only).
 *   GET                 → { owners: [...], members: [{ email, added_by, created_at }] }
 *   POST { email }      → add a member
 *   DELETE ?email=...   → remove a member
 */
export default handle(async (req, res) => {
  const user = await requireUser(req);
  if (user.role !== "owner") throw new HttpError(403, "Only owners can manage access.");

  if (req.method === "GET") {
    const members = await sql`SELECT email, added_by, created_at FROM studio_users ORDER BY created_at DESC`;
    return res.status(200).json({ owners: ownerEmails(), members });
  }

  if (req.method === "POST") {
    const email = normalizeEmail(readBody(req).email);
    if (!isEmail(email)) throw new HttpError(400, "Enter a valid email address.");
    if (ownerEmails().includes(email)) throw new HttpError(400, "That email is already an owner.");
    await sql`INSERT INTO studio_users (email, added_by) VALUES (${email}, ${user.email}) ON CONFLICT (email) DO NOTHING`;
    return res.status(201).json({ email });
  }

  if (req.method === "DELETE") {
    const email = normalizeEmail(req.query.email);
    if (!isEmail(email)) throw new HttpError(400, "Enter a valid email address.");
    await sql`DELETE FROM studio_users WHERE email = ${email}`;
    return res.status(200).json({ email });
  }

  return res.status(405).json({ error: "Method not allowed" });
});
