import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, QrCode, Copy, Check, Loader2, Search, Ban, Undo2, Sparkles, Download, ExternalLink } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { certificateVerifyUrl } from "../../utils/certificateFormat";
import { formatCertificateDate } from "../certificate/buildCertificate";
import { QR_COLORS, qrPngDataUrl, downloadQr, downloadCertificateDocx } from "../certificate/files";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const emptyForm = () => ({ name: "", email: "", role: "", department: "", project: "", start: "", end: "", issue: today() });

export default function CertificatesPage() {
  const { isOwner } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [latest, setLatest] = useState(null);
  const [list, setList] = useState({ status: "loading", items: [] });
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      const { certificates } = await api("certificates");
      setList({ status: "ready", items: certificates });
    } catch (e) {
      setList({ status: "error", items: [], message: e.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setFormError(""); };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (form.end && form.start && form.end < form.start) return setFormError("End date is before the start date.");
    setSaving(true);
    setFormError("");
    try {
      const { certificate } = await api("certificates", { method: "POST", body: form });
      setLatest({ cert: certificate, docx: "working" });
      setList((l) => ({ ...l, items: [certificate, ...l.items] }));
      setForm(emptyForm());
      // Generate the official certificate straight away.
      try {
        await downloadCertificateDocx(certificate);
        setLatest({ cert: certificate, docx: "done" });
      } catch {
        setLatest({ cert: certificate, docx: "failed" });
      }
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateItem = (cert) => {
    setList((l) => ({ ...l, items: l.items.map((x) => (x.id === cert.id ? cert : x)) }));
    setLatest((l) => (l && l.cert.id === cert.id ? { ...l, cert } : l));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list.items;
    return list.items.filter((c) => [c.id, c.name, c.email, c.role, c.department, c.project].some((v) => v && String(v).toLowerCase().includes(q)));
  }, [list.items, query]);

  return (
    <>
      <div className="st-grid">
        <form className="card st-form" onSubmit={onSubmit} noValidate={false}>
          <div>
            <span className="eyebrow">New certificate</span>
            <h1 className="st-h1">Internship certificate</h1>
            <p className="st-muted st-small">Fill in the details. A unique credential ID is created, the record is saved for public verification, and the official certificate downloads automatically.</p>
          </div>

          <Field label="Intern full name" required><input className="field-input" value={form.name} onChange={set("name")} required maxLength={200} autoComplete="off" placeholder="e.g. Riya Sharma" /></Field>
          <div className="st-row">
            <Field label="Internship role" required><input className="field-input" value={form.role} onChange={set("role")} required maxLength={200} placeholder="e.g. Web Developer Intern" /></Field>
            <Field label="Department" required><input className="field-input" value={form.department} onChange={set("department")} required maxLength={200} placeholder="e.g. Engineering" /></Field>
          </div>
          <Field label="Project / client" hint="Optional — leave empty to omit from the certificate"><input className="field-input" value={form.project} onChange={set("project")} maxLength={200} placeholder="e.g. Gaon News Website" /></Field>
          <div className="st-row st-row-3">
            <Field label="Start date" required><input className="field-input" type="date" value={form.start} onChange={set("start")} required /></Field>
            <Field label="End date" required><input className="field-input" type="date" value={form.end} onChange={set("end")} required min={form.start || undefined} /></Field>
            <Field label="Issue date" required><input className="field-input" type="date" value={form.issue} onChange={set("issue")} required /></Field>
          </div>
          <Field label="Intern email" hint="Optional — for your records, never shown publicly"><input className="field-input" type="email" value={form.email} onChange={set("email")} maxLength={254} placeholder="intern@example.com" /></Field>

          {formError && <p className="st-error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving} style={{ width: "100%", justifyContent: "center", padding: "14px" }}>
            {saving ? <><Loader2 size={16} className="st-spin" /> Generating…</> : <><Sparkles size={16} /> Generate certificate</>}
          </button>
        </form>

        <ResultPanel latest={latest} />
      </div>

      <section className="card st-list">
        <div className="st-list-head">
          <div>
            <h2 className="st-h2">Issued certificates</h2>
            <p className="st-muted st-small">{list.status === "ready" ? `${list.items.length} total` : " "}</p>
          </div>
          <label className="st-search">
            <Search size={15} aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, ID, role…" aria-label="Search certificates" />
          </label>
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
                {filtered.map((c) => <Row key={c.id} cert={c} isOwner={isOwner} onChange={updateItem} />)}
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

function ResultPanel({ latest }) {
  const [color, setColor] = useState(QR_COLORS[0].hex);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState("");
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
        <p>The credential ID, QR code and certificate appear here after you generate one.</p>
      </aside>
    );
  }

  const url = certificateVerifyUrl(cert.id);
  const run = (key, fn) => async () => { setBusy(key); try { await fn(); } finally { setBusy(""); } };
  const colorInfo = QR_COLORS.find((c) => c.hex === color);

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

      <p className="st-status-line">
        {latest.docx === "working" && <><Loader2 size={14} className="st-spin" /> Preparing certificate…</>}
        {latest.docx === "done" && <><Check size={14} style={{ color: "var(--success)" }} /> Certificate downloaded (.docx)</>}
        {latest.docx === "failed" && <span className="st-error">The record was saved, but the certificate file couldn't be created. Use the button below to try again.</span>}
      </p>

      <div className="st-qr-box">
        <div className="st-checker">{preview && <img src={preview} alt={`QR code for ${cert.id}`} />}</div>
        <div className="st-qr-side">
          <span className="field-label">QR colour</span>
          <div className="st-swatches" role="radiogroup" aria-label="QR colour">
            {QR_COLORS.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={color === c.hex} title={c.label}
                className={`st-swatch${color === c.hex ? " is-on" : ""}`} style={{ background: c.hex }} onClick={() => setColor(c.hex)} />
            ))}
          </div>
          <p className="st-hint">{colorInfo?.label}{colorInfo?.note ? ` — ${colorInfo.note}` : ""}</p>
          <p className="st-hint">Transparent background — drop it straight onto your Word document.</p>
        </div>
      </div>

      <div className="st-actions">
        <button className="btn btn-primary" onClick={run("docx", () => downloadCertificateDocx(cert))} disabled={!!busy}>
          {busy === "docx" ? <Loader2 size={15} className="st-spin" /> : <FileText size={15} />} Certificate (.docx)
        </button>
        <button className="btn btn-outline btn-primary" onClick={run("png", () => downloadQr(cert, "png", color))} disabled={!!busy}>
          <Download size={15} /> QR PNG
        </button>
        <button className="btn btn-outline btn-primary" onClick={run("svg", () => downloadQr(cert, "svg", color))} disabled={!!busy}>
          <Download size={15} /> QR SVG
        </button>
      </div>
    </aside>
  );
}

function Row({ cert, isOwner, onChange }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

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

  return (
    <tr>
      <td><code className="st-id st-id-sm">{cert.id}</code></td>
      <td><div className="st-cell-main">{cert.name}</div>{cert.department && <div className="st-hint">{cert.department}</div>}</td>
      <td>{cert.role || "—"}</td>
      <td className="st-nowrap">{cert.issue ? formatCertificateDate(cert.issue) : "—"}</td>
      <td><span className={`st-badge st-badge-${cert.status}`}>{cert.status}</span></td>
      <td>
        <div className="st-row-actions">
          <button className="btn btn-ghost btn-xs" title="Download certificate (.docx)"
            onClick={act("docx", () => downloadCertificateDocx(cert))} disabled={!!busy}>
            {busy === "docx" ? <Loader2 size={14} className="st-spin" /> : <FileText size={14} />} Certificate
          </button>
          <button className="btn btn-ghost btn-xs" title="Download transparent QR (PNG)" onClick={act("qr", () => downloadQr(cert, "png", QR_COLORS[0].hex))} disabled={!!busy}>
            <QrCode size={14} /> QR
          </button>
          <CopyButton text={certificateVerifyUrl(cert.id)} label="verification link" />
          {isOwner && (cert.status === "revoked"
            ? <button className="btn btn-ghost btn-xs" onClick={restore} disabled={!!busy}><Undo2 size={14} /> Restore</button>
            : <button className="btn btn-ghost btn-xs st-danger" onClick={revoke} disabled={!!busy}><Ban size={14} /> Revoke</button>)}
        </div>
        {err && <div className="st-error st-small">{err}</div>}
      </td>
    </tr>
  );
}
