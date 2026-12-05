import { handle, requireUser } from "./_auth.js";

/** GET /api/studio/me — who is signed in and whether they may use Studio. */
export default handle(async (req, res) => {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const user = await requireUser(req);
  return res.status(200).json(user);
});
