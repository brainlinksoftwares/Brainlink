import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, Trash2, Loader2, Check, Lock, Save } from "lucide-react";
import { api } from "../api";
import { prepareSignatoryImage } from "../certificate/imagePrep";
import { forgetPrivateImages } from "../certificate/files";
import { DEFAULT_DRIVE_FOLDER_ID, parseFolderId } from "../certificate/drive";

/** Owners: signatory stamp and default signatory details. */
export default function SettingsPage() {
  const [meta, setMeta] = useState({ status: "loading" });

  const load = useCallback(async () => {
    try {
      setMeta({ status: "ready", ...(await api("assets")) });
    } catch (e) {
      setMeta({ status: "error", message: e.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="st-narrow">
      <span className="eyebrow">Settings</span>
      <h1 className="st-h1">Signatory &amp; stamp</h1>
      <p className="st-muted st-small" style={{ marginBottom: 20 }}>
        Applied to every certificate. <Lock size={12} style={{ verticalAlign: "-1px" }} /> The stamp is kept private: it is stored
        in the database and only sent to signed-in Studio users while a certificate is being generated — it is never in the
        website code or at a public address.
      </p>

      {meta.status === "loading" && <p className="st-muted"><Loader2 size={15} className="st-spin" /> Loading…</p>}
      {meta.status === "error" && <p className="st-error">{meta.message}</p>}
      {meta.status === "ready" && (
        <>
          <ImageSlot
            assetKey="stamp" title="Authorised signatory stamp" required
            hint="Stamped (centred above the signatory's name) on every certificate. Certificates can't be generated until this is uploaded."
            info={meta.stamp} onChange={load}
          />
          <Defaults initial={meta.defaults || {}} />
        </>
      )}
    </div>
  );
}

function ImageSlot({ assetKey, title, hint, info, onChange, required }) {
  const [current, setCurrent] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    let live = true;
    setCurrent("");
    if (info) {
      api(`assets?key=${assetKey}`)
        .then((a) => live && setCurrent(`data:${a.mime};base64,${a.data}`))
        .catch(() => {});
    }
    return () => { live = false; };
  }, [assetKey, info]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      setPending(await prepareSignatoryImage(file));
    } catch (err) {
      setError(err.message);
    }
  };

  const save = async () => {
    setBusy("save"); setError("");
    try {
      await api("assets", { method: "PUT", body: { key: assetKey, mime: pending.mime, data: pending.base64 } });
      forgetPrivateImages();
      setPending(null);
      onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove the ${title.toLowerCase()}?`)) return;
    setBusy("remove"); setError("");
    try {
      await api(`assets?key=${assetKey}`, { method: "DELETE" });
      forgetPrivateImages();
      onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const shown = pending?.previewUrl || current;
  return (
    <section className="card st-slot">
      <div className="st-checker st-checker-lg">{shown ? <img src={shown} alt={title} /> : <span className="st-hint">Not uploaded</span>}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <h2 className="st-h2">{title}{required && !info && <span className="st-badge st-badge-revoked" style={{ marginLeft: 8 }}>required</span>}</h2>
        <p className="st-hint">{hint}</p>
        {info && !pending && <p className="st-hint"><Check size={12} style={{ color: "var(--success)" }} /> Uploaded by {info.updated_by} on {new Date(info.updated_at).toLocaleDateString()}</p>}
        {pending && (
          <p className="st-hint">
            Preview{pending.removedBackground ? " — the plain background was made transparent" : ""}. Save to apply it to new certificates.
          </p>
        )}
        <div className="st-actions" style={{ marginTop: 12 }}>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={pick} />
          {pending ? (
            <>
              <button className="btn btn-primary btn-sm" onClick={save} disabled={!!busy}>{busy === "save" ? <Loader2 size={14} className="st-spin" /> : <Save size={14} />} Save</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setPending(null)} disabled={!!busy}>Cancel</button>
            </>
          ) : (
            <>
              <button className="btn btn-outline btn-primary btn-sm" onClick={() => fileRef.current?.click()} disabled={!!busy}><Upload size={14} /> {info ? "Replace" : "Upload"}</button>
              {info && <button className="btn btn-ghost btn-sm st-danger" onClick={remove} disabled={!!busy}>{busy === "remove" ? <Loader2 size={14} className="st-spin" /> : <Trash2 size={14} />} Remove</button>}
            </>
          )}
        </div>
        {error && <p className="st-error">{error}</p>}
      </div>
    </section>
  );
}

function Defaults({ initial }) {
  const [form, setForm] = useState({
    signatoryName: initial.signatoryName || "",
    signatoryTitle: initial.signatoryTitle || "",
    organisation: initial.organisation || "Brainlink Softwares",
    driveFolder: initial.driveFolderId || DEFAULT_DRIVE_FOLDER_ID,
  });
  const [state, setState] = useState("");
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setState(""); };

  const save = async (e) => {
    e.preventDefault();
    const driveFolderId = parseFolderId(form.driveFolder);
    if (!driveFolderId) return setState("Paste the Google Drive folder link (…/folders/…) or its ID.");
    setState("saving");
    try {
      const { driveFolder, ...rest } = form;
      await api("assets", { method: "PUT", body: { key: "defaults", value: { ...rest, driveFolderId } } });
      setState("saved");
    } catch (err) {
      setState(err.message);
    }
  };

  return (
    <form className="card st-form" onSubmit={save} style={{ marginTop: 16 }}>
      <div>
        <h2 className="st-h2">Defaults</h2>
        <p className="st-hint">Pre-filled on every new certificate (they can still be changed per certificate).</p>
      </div>
      <div className="st-row">
        <label className="st-field"><span className="field-label">Signatory name</span><input className="field-input" value={form.signatoryName} onChange={set("signatoryName")} maxLength={200} placeholder="e.g. Aaditya Vishnoi" /></label>
        <label className="st-field"><span className="field-label">Designation</span><input className="field-input" value={form.signatoryTitle} onChange={set("signatoryTitle")} maxLength={200} placeholder="e.g. Founder & Director" /></label>
      </div>
      <label className="st-field"><span className="field-label">Organisation</span><input className="field-input" value={form.organisation} onChange={set("organisation")} maxLength={200} /></label>
      <label className="st-field">
        <span className="field-label">Google Drive folder for certificate PDFs</span>
        <input className="field-input" value={form.driveFolder} onChange={set("driveFolder")} placeholder="https://drive.google.com/drive/folders/…" />
        <span className="st-hint">Used for the “Open certificates folder” shortcut. Upload each generated PDF here and paste its link into Studio.</span>
      </label>
      <div className="st-actions">
        <button className="btn btn-primary btn-sm" disabled={state === "saving"}>{state === "saving" ? <Loader2 size={14} className="st-spin" /> : <Save size={14} />} Save defaults</button>
        {state === "saved" && <span className="st-hint" style={{ alignSelf: "center" }}><Check size={12} style={{ color: "var(--success)" }} /> Saved</span>}
      </div>
      {state && !["saving", "saved"].includes(state) && <p className="st-error">{state}</p>}
    </form>
  );
}
