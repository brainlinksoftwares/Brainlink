import { useCallback, useEffect, useState } from "react";
import { UserPlus, Trash2, Loader2, Crown } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";

/** Owners add or remove the Google accounts allowed to use Studio. */
export default function AccessPage() {
  const { user } = useAuth();
  const [data, setData] = useState({ status: "loading", owners: [], members: [] });
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await api("access");
      setData({ status: "ready", ...d });
    } catch (e) {
      setData({ status: "error", owners: [], members: [], message: e.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy("add"); setError("");
    try {
      await api("access", { method: "POST", body: { email } });
      setEmail("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async (m) => {
    if (!window.confirm(`Remove ${m}? They will no longer be able to sign in to Studio.`)) return;
    setBusy(m); setError("");
    try {
      await api(`access?email=${encodeURIComponent(m)}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="st-narrow">
      <span className="eyebrow">Access</span>
      <h1 className="st-h1">Who can use Studio</h1>
      <p className="st-muted st-small" style={{ marginBottom: 24 }}>
        People sign in with their Google account. Only the emails below are let in. Members can generate certificates;
        owners can also manage this list and revoke certificates.
      </p>

      <form className="card st-add" onSubmit={add}>
        <label className="st-field" style={{ flex: 1 }}>
          <span className="field-label">Google account email</span>
          <input className="field-input" type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} placeholder="name@gmail.com" maxLength={254} />
        </label>
        <button className="btn btn-primary" disabled={busy === "add"} style={{ alignSelf: "flex-end" }}>
          {busy === "add" ? <Loader2 size={15} className="st-spin" /> : <UserPlus size={15} />} Add
        </button>
      </form>
      {error && <p className="st-error" role="alert">{error}</p>}

      <section className="card" style={{ marginTop: 20, padding: 0 }}>
        {data.status === "loading" && <p className="st-muted st-pad"><Loader2 size={15} className="st-spin" /> Loading…</p>}
        {data.status === "error" && <p className="st-error st-pad">{data.message}</p>}
        {data.status === "ready" && (
          <ul className="st-people">
            {data.owners.map((o) => (
              <li key={o}>
                <span>{o}{o === user.email && <span className="st-hint"> (you)</span>}</span>
                <span className="st-role st-role-owner"><Crown size={12} /> owner</span>
              </li>
            ))}
            {data.members.map((m) => (
              <li key={m.email}>
                <span>
                  {m.email}
                  {m.added_by && <span className="st-hint"> · added by {m.added_by}</span>}
                </span>
                <button className="btn btn-ghost btn-xs st-danger" onClick={() => remove(m.email)} disabled={busy === m.email} aria-label={`Remove ${m.email}`}>
                  {busy === m.email ? <Loader2 size={14} className="st-spin" /> : <Trash2 size={14} />} Remove
                </button>
              </li>
            ))}
            {!data.members.length && <li className="st-muted">No members yet — add an email above.</li>}
          </ul>
        )}
      </section>
      <p className="st-hint" style={{ marginTop: 12 }}>
        Owners are set on the server (Vercel environment variable <code>STUDIO_OWNER_EMAILS</code>).
      </p>
    </div>
  );
}
