import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileDown, QrCode, Copy, Check, Loader2, Search, Ban, Undo2, Sparkles, Download, ExternalLink,
  Trash2, AlertTriangle, Circle, ChevronDown, FolderOpen, Files,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { certificateVerifyUrl } from "../../utils/certificateFormat";
import { formatCertificateDate } from "../certificate/certificatePdf";
import { QR_COLORS, qrPngDataUrl, downloadQr, buildCertificatePdfBytes, downloadPdfBytes, downloadLetter } from "../certificate/files";
import { DEFAULT_DRIVE_FOLDER_ID, driveFolderUrl } from "../certificate/drive";
import {
  emptyDocuments, withLetterDates, OfferFields, LorFields, DriveLinkForm, DocumentsEditor, docFileUrl,
} from "./InternDocuments";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const emptyForm = (d = {}) => ({
  name: "", email: "", role: "", department: "", project: "", start: "", end: "", issue: today(), expiry: "",
  title: "Certificate of Internship", organisation: d.organisation || "Brainlink Softwares",
  signatoryName: d.signatoryName || "", signatoryTitle: d.signatoryTitle || "",
  status: "valid", publicNote: "", internalNote: "",
});

export default function CertificatesPage() {
  const { isOwner } = useAuth();
  const [defaults, setDefaults] = useState(null);
  const [hasStamp, setHasStamp] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [more, setMore] = useState(false);
  const [docs, setDocs] = useState(emptyDocuments);
  const [make, setMake] = useState({ offer: true, lor: true });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [latest, setLatest] = useState(null);
  const [list, setList] = useState({ status: "loading", items: [] });
  const [query, setQuery] = useState("");
  const folderUrl = driveFolderUrl(defaults?.driveFolderId || DEFAULT_DRIVE_FOLDER_ID);

  const load = useCallback(async () => {
    try {
      const { certificates } = await api("certificates");
      setList({ status: "ready", items: certificates });
    } catch (e) {
      setList({ status: "error", items: [], message: e.message });
    }
  }, []);

  useEffect(() => {
    load();
    api("assets")
      .then((a) => {
        const d = a.defaults || {};
        setDefaults(d);
        setHasStamp(!!a.stamp);
        // Fill signatory defaults without overwriting anything already typed.
        setForm((f) => ({
          ...f,
          signatoryName: f.signatoryName || d.signatoryName || "",
          signatoryTitle: f.signatoryTitle || d.signatoryTitle || "",
          organisation: f.organisation === "Brainlink Softwares" && d.organisation ? d.organisation : f.organisation,
        }));
      })
      .catch(() => { setDefaults({}); setHasStamp(null); });
  }, [load]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setFormError(""); };
  const upsert = (cert) => {
    setList((l) => ({ ...l, items: l.items.some((x) => x.id === cert.id) ? l.items.map((x) => (x.id === cert.id ? cert : x)) : [cert, ...l.items] }));
    setLatest((l) => (l && l.cert.id === cert.id ? { ...l, cert } : l));
  };
  const removeItem = (id) => {
    setList((l) => ({ ...l, items: l.items.filter((x) => x.id !== id) }));
    setLatest((l) => (l?.cert.id === id ? null : l));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (hasStamp === false) return setFormError("Upload the authorised signatory stamp in Settings before generating certificates.");
    if (form.end && form.start && form.end < form.start) return setFormError("End date is before the start date.");
    if (form.expiry && form.issue && form.expiry < form.issue) return setFormError("Expiry date is before the issue date.");

    if (make.offer && docs.offer.stipendType === "paid" && !(Number(docs.offer.stipendAmount) > 0)) return setFormError("Enter the monthly stipend amount for the offer letter.");

    setSaving(true);
    setFormError("");
    let cert;
    try {
      // Dates are only set for the letters being generated, so the verify page lists just those.
      const documents = withLetterDates(docs, form, make);
      ({ certificate: cert } = await api("certificates", { method: "POST", body: { ...form, documents } }));
    } catch (err) {
      setSaving(false);
      return setFormError(err.message);
    }
    upsert(cert);
    setForm(emptyForm(defaults || {}));
    setDocs(emptyDocuments());
    const steps = { certificate: "working", offer: make.offer ? "waiting" : "skip", lor: make.lor ? "waiting" : "skip" };
    const show = (patch, message = "") => { Object.assign(steps, patch); setLatest({ cert, steps: { ...steps }, message }); };
    show({});
    try {
      downloadPdfBytes(await buildCertificatePdfBytes(cert), cert);
      show({ certificate: "done" });
      for (const kind of ["offer", "lor"]) {
        if (!make[kind]) continue;
        show({ [kind]: "working" });
        await downloadLetter(kind, cert);
        show({ [kind]: "done" });
      }
    } catch (err) {
      const failed = Object.keys(steps).find((k) => steps[k] === "working");
      show({ [failed]: "failed" }, err.message);
    }
    setSaving(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list.items;
    return list.items.filter((c) => [c.id, c.name, c.email, c.role, c.department, c.project].some((v) => v && String(v).toLowerCase().includes(q)));
  }, [list.items, query]);

  return (
    <>
      {hasStamp === false && (
        <div className="st-banner" role="alert">
          <AlertTriangle size={16} /> The authorised signatory stamp hasn't been uploaded, so certificates can't be generated yet.
          {isOwner ? " Upload it in Settings." : " Ask an owner to upload it in Settings."}
        </div>
      )}
      <div className="st-grid">
        <form className="card st-form" onSubmit={onSubmit}>
          <div>
            <span className="eyebrow">New certificate</span>
            <h1 className="st-h1">Internship certificate</h1>
            <p className="st-muted st-small">One click creates a unique credential ID, saves the record for public verification and downloads the certificate — plus the offer letter and letter of recommendation if selected. Then upload the PDFs to the Drive folder and paste their links here.</p>
          </div>

          <fieldset className="st-fieldset">
            <legend>Intern</legend>
            <Field label="Full name" required><input className="field-input" value={form.name} onChange={set("name")} required maxLength={200} autoComplete="off" placeholder="e.g. Riya Sharma" /></Field>
            <Field label="Email" hint="Private — for your records, never shown publicly"><input className="field-input" type="email" value={form.email} onChange={set("email")} maxLength={254} placeholder="intern@example.com" /></Field>
          </fieldset>

          <fieldset className="st-fieldset">
            <legend>Internship</legend>
            <div className="st-row">
              <Field label="Role" required><input className="field-input" value={form.role} onChange={set("role")} required maxLength={200} placeholder="e.g. Web Developer Intern" /></Field>
              <Field label="Department" hint="Optional"><input className="field-input" value={form.department} onChange={set("department")} maxLength={200} placeholder="e.g. Engineering" /></Field>
            </div>
            <Field label="Project / client" hint="Optional"><input className="field-input" value={form.project} onChange={set("project")} maxLength={200} placeholder="e.g. Gaon News Website" /></Field>
            <div className="st-row">
              <Field label="Start date" required><input className="field-input" type="date" value={form.start} onChange={set("start")} required /></Field>
              <Field label="End date" required><input className="field-input" type="date" value={form.end} onChange={set("end")} required min={form.start || undefined} /></Field>
            </div>
          </fieldset>

          <fieldset className="st-fieldset">
            <legend>Certificate</legend>
            <div className="st-row">
              <Field label="Title" required><input className="field-input" value={form.title} onChange={set("title")} required maxLength={120} /></Field>
              <Field label="Issue date" required><input className="field-input" type="date" value={form.issue} onChange={set("issue")} required /></Field>
            </div>
            <div className="st-row">
              <Field label="Signatory name" hint="Default set in Settings"><input className="field-input" value={form.signatoryName} onChange={set("signatoryName")} maxLength={200} placeholder="Authorised Signatory" /></Field>
              <Field label="Signatory designation"><input className="field-input" value={form.signatoryTitle} onChange={set("signatoryTitle")} maxLength={200} placeholder="e.g. Founder & Director" /></Field>
            </div>
          </fieldset>

          <fieldset className="st-fieldset">
            <legend>Also generate</legend>
            <div className="st-checks">
              <label className="field-checkbox-row"><input type="checkbox" checked={make.offer} onChange={(e) => setMake((m) => ({ ...m, offer: e.target.checked }))} /> <span>Offer letter</span></label>
              <label className="field-checkbox-row"><input type="checkbox" checked={make.lor} onChange={(e) => setMake((m) => ({ ...m, lor: e.target.checked }))} /> <span>Letter of recommendation</span></label>
            </div>
            <span className="st-hint" style={{ marginTop: 0 }}>Both carry the same credential ID, QR code and the authorised signatory stamp. For existing interns use “Documents” in the list below.</span>
            {make.offer && (<><span className="st-sub">Offer letter</span><OfferFields value={docs.offer} onChange={(offer) => setDocs((d) => ({ ...d, offer }))} /></>)}
            {make.lor && (<><span className="st-sub">Letter of recommendation</span><LorFields value={docs.lor} onChange={(lor) => setDocs((d) => ({ ...d, lor }))} intern={form} /></>)}
          </fieldset>

          <button type="button" className="st-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
            <ChevronDown size={14} style={{ transform: more ? "rotate(180deg)" : "none" }} /> More details (organisation, expiry, status, notes)
          </button>
          {more && (
            <fieldset className="st-fieldset">
              <div className="st-row">
                <Field label="Organisation"><input className="field-input" value={form.organisation} onChange={set("organisation")} maxLength={200} /></Field>
                <Field label="Expiry date" hint="Optional — most internship certificates don't expire"><input className="field-input" type="date" value={form.expiry} onChange={set("expiry")} min={form.issue || undefined} /></Field>
              </div>
              <Field label="Status on the verification page">
                <select className="field-select field-input" value={form.status} onChange={set("status")}>
                  <option value="valid">Valid — verifies immediately</option>
                  <option value="pending">Pending — shows “verification pending” until activated</option>
                </select>
              </Field>
              <Field label="Public note" hint="Shown on the public verification page"><textarea className="field-input" rows={2} value={form.publicNote} onChange={set("publicNote")} maxLength={1000} /></Field>
              <Field label="Internal note" hint="Private — only visible in Studio"><textarea className="field-input" rows={2} value={form.internalNote} onChange={set("internalNote")} maxLength={2000} /></Field>
            </fieldset>
          )}

          {formError && <p className="st-error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving || hasStamp === false} style={{ width: "100%", justifyContent: "center", padding: "14px" }}>
            {saving ? <><Loader2 size={16} className="st-spin" /> Generating…</> : <><Sparkles size={16} /> {make.offer || make.lor ? "Generate certificate & letters" : "Generate certificate"}</>}
          </button>
        </form>

        <ResultPanel latest={latest} folderUrl={folderUrl} onUpdated={upsert} />
      </div>

      <section className="card st-list">
        <div className="st-list-head">
          <div>
            <h2 className="st-h2">Issued certificates</h2>
            <p className="st-muted st-small">{list.status === "ready" ? `${list.items.length} total · ${list.items.filter((c) => !c.fileUrl).length} certificates without a Drive link` : " "}</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <a className="btn btn-ghost btn-sm" href={folderUrl} target="_blank" rel="noopener noreferrer"><FolderOpen size={14} /> Certificates folder</a>
            <label className="st-search">
              <Search size={15} aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, ID, role…" aria-label="Search certificates" />
            </label>
          </div>
        </div>

        {list.status === "loading" && <p className="st-muted st-pad"><Loader2 size={15} className="st-spin" /> Loading…</p>}
        {list.status === "error" && <p className="st-error st-pad">{list.message} <button className="btn btn-ghost btn-xs" onClick={load}>Retry</button></p>}
        {list.status === "ready" && !filtered.length && <p className="st-muted st-pad">{query ? "No matches." : "No certificates yet."}</p>}
        {list.status === "ready" && filtered.length > 0 && (
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr><th>Credential ID</th><th>Intern</th><th>Role</th><th>Issued</th><th>Status</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {filtered.map((c) => <Row key={c.id} cert={c} isOwner={isOwner} onChange={upsert} onDeleted={removeItem} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Field({ label, required, hint, children }) {
  return (
    <label className="st-field">
      <span className="field-label">{label}{required && <span aria-hidden="true"> *</span>}</span>
      {children}
      {hint && <span className="st-hint">{hint}</span>}
    </label>
  );
}

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-xs st-copy"
      onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}
      aria-label={`Copy ${label}`}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? "Copied" : "Copy"}
    </button>
  );
}

function Step({ state, children }) {
  const icon = {
    done: <Check size={14} style={{ color: "var(--success)" }} />,
    working: <Loader2 size={14} className="st-spin" />,
    failed: <AlertTriangle size={14} style={{ color: "var(--warning)" }} />,
  }[state] || <Circle size={10} style={{ color: "var(--muted2)" }} />;
  return <li className={`st-step st-step-${state || "todo"}`}>{icon}<div>{children}</div></li>;
}

function ResultPanel({ latest, folderUrl, onUpdated }) {
  const [color, setColor] = useState(QR_COLORS[0].hex);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const cert = latest?.cert;

  useEffect(() => {
    let live = true;
    if (cert) qrPngDataUrl(cert.id, color, 480).then((u) => live && setPreview(u));
    return () => { live = false; };
  }, [cert, color]);

  if (!cert) {
    return (
      <aside className="card st-result st-result-empty">
        <QrCode size={40} strokeWidth={1.4} aria-hidden="true" />
        <p>The credential ID, QR code and PDF appear here after you generate a certificate.</p>
      </aside>
    );
  }

  const url = certificateVerifyUrl(cert.id);
  const run = (key, fn) => async () => { setBusy(key); setError(""); try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(""); } };
  const colorInfo = QR_COLORS.find((c) => c.hex === color);
  const st = latest.steps || {};
  const again = (key, fn) => (
    <button type="button" className="st-inline-btn" onClick={run(key, fn)} disabled={!!busy}>{busy === key ? "preparing…" : "download again"}</button>
  );
  const docs = [
    { key: "certificate", label: "Certificate", state: st.certificate, dl: async () => downloadPdfBytes(await buildCertificatePdfBytes(cert), cert) },
    st.offer !== "skip" && { key: "offer", label: "Offer letter", state: st.offer, dl: () => downloadLetter("offer", cert) },
    st.lor !== "skip" && { key: "lor", label: "Letter of recommendation", state: st.lor, dl: () => downloadLetter("lor", cert) },
  ].filter(Boolean);

  return (
    <aside className="card st-result" aria-live="polite">
      <span className="eyebrow">Generated</span>
      <p className="st-small st-muted" style={{ marginBottom: 4 }}>{cert.name}</p>
      <div className="st-id-row">
        <code className="st-id">{cert.id}</code>
        <CopyButton text={cert.id} label="credential ID" />
      </div>
      <div className="st-id-row" style={{ marginTop: 6 }}>
        <a className="st-link" href={url} target="_blank" rel="noopener noreferrer">{url.replace("https://", "")} <ExternalLink size={12} /></a>
        <CopyButton text={url} label="verification link" />
      </div>

      <ol className="st-steps">
        <Step state="done">Saved to the database — verifiable now</Step>
        {docs.map((d) => (
          <Step key={d.key} state={d.state}>
            {d.label} PDF {d.state === "failed" ? "couldn't be created" : d.state === "done" ? "downloaded" : "being prepared"} · {again(d.key, d.dl)}
          </Step>
        ))}
        <Step state={docs.every((d) => docFileUrl(cert, d.key)) ? "done" : undefined}>
          Upload the PDFs to the{" "}
          <a className="st-link" href={folderUrl} target="_blank" rel="noopener noreferrer">certificates folder <ExternalLink size={11} /></a>
          , set sharing to <strong>Anyone with the link → Viewer</strong>, then paste each link:
          {docs.map((d) => (
            <div key={d.key} style={{ marginTop: 8 }}>
              <span className="st-hint" style={{ marginTop: 0 }}>{d.label}</span>
              <DriveLinkForm cert={cert} doc={d.key} onSaved={onUpdated} />
            </div>
          ))}
        </Step>
        <Step state={cert.fileUrl ? "done" : undefined}>
          {cert.fileUrl
            ? <>Shown on the <a className="st-link" href={url} target="_blank" rel="noopener noreferrer">verification page <ExternalLink size={11} /></a> when the QR is scanned</>
            : "Then the documents are shown on the verification page when the QR is scanned"}
        </Step>
      </ol>
      {(latest.message || error) && <p className="st-error st-small">{error || latest.message}</p>}

      <div className="st-qr-box">
        <div className="st-checker">{preview && <img src={preview} alt={`QR code for ${cert.id}`} />}</div>
        <div className="st-qr-side">
          <span className="field-label">QR code only (transparent)</span>
          <div className="st-swatches" role="radiogroup" aria-label="QR colour">
            {QR_COLORS.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={color === c.hex} title={c.label}
                className={`st-swatch${color === c.hex ? " is-on" : ""}`} style={{ background: c.hex }} onClick={() => setColor(c.hex)} />
            ))}
          </div>
          <p className="st-hint">{colorInfo?.label}{colorInfo?.note ? ` — ${colorInfo.note}` : ""}</p>
          <div className="st-actions" style={{ marginTop: 8 }}>
            <button className="btn btn-ghost btn-xs" onClick={run("png", () => downloadQr(cert, "png", color))} disabled={!!busy}><Download size={13} /> PNG</button>
            <button className="btn btn-ghost btn-xs" onClick={run("svg", () => downloadQr(cert, "svg", color))} disabled={!!busy}><Download size={13} /> SVG</button>
          </div>
        </div>
      </div>
    </aside>
  );
}

function Row({ cert, isOwner, onChange, onDeleted }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);

  const act = (key, fn) => async () => {
    setBusy(key); setErr("");
    try { await fn(); } catch (e) { setErr(e.message || "Failed"); } finally { setBusy(""); }
  };
  const revoke = act("revoke", async () => {
    const reason = window.prompt(`Revoke ${cert.id} (${cert.name})?\n\nReason shown on the public verification page (optional):`, "");
    if (reason === null) return;
    const { certificate } = await api("certificates", { method: "PATCH", body: { id: cert.id, action: "revoke", reason } });
    onChange(certificate);
  });
  const restore = act("restore", async () => {
    if (!window.confirm(`Mark ${cert.id} as valid again?`)) return;
    const { certificate } = await api("certificates", { method: "PATCH", body: { id: cert.id, action: "restore" } });
    onChange(certificate);
  });
  const remove = act("delete", async () => {
    const typed = window.prompt(
      `Permanently delete ${cert.id} (${cert.name})?\n\nThe verification page will then say "not found". This can't be undone — use Revoke instead to keep a record.\n\nType DELETE to confirm:`
    );
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== "DELETE") throw new Error("Not deleted — you didn't type DELETE.");
    await api(`certificates?id=${encodeURIComponent(cert.id)}`, { method: "DELETE" });
    onDeleted(cert.id);
    if (cert.fileUrl) window.alert(`Deleted. Remember to also delete the PDF from Google Drive (it is still shared):\n${cert.fileUrl}`);
  });

  return (
    <>
      <tr>
        <td><code className="st-id st-id-sm">{cert.id}</code></td>
        <td><div className="st-cell-main">{cert.name}</div>{cert.department && <div className="st-hint">{cert.department}</div>}</td>
        <td>{cert.role || "—"}</td>
        <td className="st-nowrap">{cert.issue ? formatCertificateDate(cert.issue) : "—"}</td>
        <td><span className={`st-badge st-badge-${cert.status}`}>{cert.status}</span></td>
        <td>
          <div className="st-row-actions">
            <button className="btn btn-ghost btn-xs" title="Download the certificate PDF" onClick={act("pdf", async () => downloadPdfBytes(await buildCertificatePdfBytes(cert), cert))} disabled={!!busy}>
              {busy === "pdf" ? <Loader2 size={14} className="st-spin" /> : <FileDown size={14} />} PDF
            </button>
            {cert.fileUrl && (
              <a className="btn btn-ghost btn-xs" href={cert.fileUrl} target="_blank" rel="noopener noreferrer" title="Open the PDF on Google Drive"><ExternalLink size={14} /> Drive</a>
            )}
            <button className={`btn btn-ghost btn-xs${cert.fileUrl ? "" : " st-attention"}`} onClick={() => setOpen((v) => !v)} disabled={!!busy}
              title="Offer letter, letter of recommendation and Drive links" aria-expanded={open}>
              <Files size={14} /> Documents
            </button>
            <button className="btn btn-ghost btn-xs" title="Download transparent QR (PNG)" onClick={act("qr", () => downloadQr(cert, "png", QR_COLORS[0].hex))} disabled={!!busy}>
              <QrCode size={14} /> QR
            </button>
            <CopyButton text={certificateVerifyUrl(cert.id)} label="verification link" />
            {isOwner && (cert.status === "revoked"
              ? <button className="btn btn-ghost btn-xs" onClick={restore} disabled={!!busy}><Undo2 size={14} /> Restore</button>
              : <button className="btn btn-ghost btn-xs st-danger" onClick={revoke} disabled={!!busy}><Ban size={14} /> Revoke</button>)}
            {isOwner && (
              <button className="btn btn-ghost btn-xs st-danger" onClick={remove} disabled={!!busy} title="Delete permanently">
                {busy === "delete" ? <Loader2 size={14} className="st-spin" /> : <Trash2 size={14} />} Delete
              </button>
            )}
          </div>
          {err && <div className="st-error st-small">{err}</div>}
        </td>
      </tr>
      {open && (
        <tr className="st-subrow">
          <td colSpan={6}>
            <DocumentsEditor cert={cert} onChange={onChange} onClose={() => setOpen(false)} />
          </td>
        </tr>
      )}
    </>
  );
}
