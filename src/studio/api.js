import { auth } from "./config/firebase";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Calls a Studio API route with the signed-in user's Google (Firebase) ID token. */
export async function api(path, { method = "GET", body } = {}) {
  const user = auth.currentUser;
  if (!user) throw new ApiError(401, "Please sign in.");
  const token = await user.getIdToken();
  let res;
  try {
    res = await fetch(`/api/studio/${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your internet connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  return data;
}
