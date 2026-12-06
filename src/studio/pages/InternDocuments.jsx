import { useEffect, useState } from "react";
import { Loader2, Link2, FileDown, Save, X, ExternalLink } from "lucide-react";
import { api } from "../api";
import { driveFileIdFromLink, isDriveFolderLink } from "../certificate/drive";
import { buildCertificatePdfBytes, downloadPdfBytes, downloadLetter } from "../certificate/files";
import { defaultLorWork, defaultLorQualities, defaultRecommendFor, WORK_MODES } from "../certificate/letterText";

/**
 * Offer letter + letter of recommendation fields, the per-intern Documents
 * panel (for new and existing interns), and the Drive link form.
 */

export const emptyDocuments = () => ({
  offer: { date: "", stipendType: "unpaid", stipendAmount: "", mode: "Remote" },
  lor: { date: "", work: "", qualities: "", recommendFor: "" },
});

/** Merges saved details over the empty shape (saved records may lack keys). */
export const documentsFromRecord = (d) => {
  const e = emptyDocuments();
  return {
    offer: { ...e.offer, ...Object.fromEntries(Object.entries(d?.offer || {}).filter(([k, v]) => k !== "fileUrl" && v != null)) },
    lor: { ...e.lor, ...Object.fromEntries(Object.entries(d?.lor || {}).filter(([k, v]) => k !== "fileUrl" && v != null)) },
  };
};

/** Fills the dates a generated letter needs: offer → start date, LOR → issue date. */
export function withLetterDates(docs, cert, { offer = true, lor = true } = {}) {
  return {
    offer: { ...docs.offer, date: offer ? docs.offer.date || cert.start || "" : docs.offer.date },
    lor: { ...docs.lor, date: lor ? docs.lor.date || cert.issue || cert.end || "" : docs.lor.date },
  };
}

function Field({ label, hint, children }) {
  return (
    <label className="st-field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="st-hint">{hint}</span>}
    </label>
  );
}

export function OfferFields({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  return (
    <>
      <div className="st-row">
        <Field label="Offer letter date" hint="Leave empty to use the start date"><input className="field-input" type="date" value={value.date} onChange={set("date")} /></Field>
        <Field label="Mode of work">
          <select className="field-select field-input" value={value.mode || ""} onChange={set("mode")}>
            {WORK_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
            <option value="">Not specified</option>
          </select>
        </Field>
      </div>
      <div className="st-row">
        <Field label="Stipend">
          <select className="field-select field-input" value={value.stipendType} onChange={set("stipendType")}>
            <option value="unpaid">Unpaid internship</option>
            <option value="paid">Paid — monthly stipend</option>
          </select>
        </Field>
        {value.stipendType === "paid" && (
          <Field label="Monthly stipend (INR)"><input className="field-input" inputMode="numeric" value={value.stipendAmount} onChange={set("stipendAmount")} placeholder="e.g. 10000" maxLength={12} /></Field>
        )}
      </div>
    </>
  );
}

export function LorFields({ value, onChange, intern }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const ready = intern?.name && intern?.role;
  const fillStandard = () => onChange({
    ...value,
    work: value.work || defaultLorWork(intern),
    qualities: value.qualities || defaultLorQualities(intern),
    recommendFor: value.recommendFor || defaultRecommendFor(intern),
  });
  return (
    <>
      <div className="st-row">
        <Field label="Letter date" hint="Leave empty to use the issue date"><input className="field-input" type="date" value={value.date} onChange={set("date")} /></Field>
        <Field label="Recommended for" hint={ready ? `Empty = “${defaultRecommendFor(intern)}”` : "e.g. full stack and software engineering roles"}>
          <input className="field-input" value={value.recommendFor} onChange={set("recommendFor")} maxLength={200} />
        </Field>
      </div>
      <Field label="What the intern worked on" hint="Leave empty to use the standard wording">
        <textarea className="field-input" rows={3} value={value.work} onChange={set("work")} maxLength={1500} placeholder={ready ? defaultLorWork(intern) : ""} />
      </Field>
      <Field label="Qualities and conduct" hint="Leave empty to use the standard wording">
        <textarea className="field-input" rows={2} value={value.qualities} onChange={set("qualities")} maxLength={1500} placeholder={ready ? defaultLorQualities(intern) : ""} />
      </Field>
      {ready && (
        <button type="button" className="st-inline-btn" style={{ alignSelf: "flex-start" }} onClick={fillStandard}>Insert the standard wording to edit it</button>
      )}
    </>
  );
}

/** Client-side check that mirrors the server, with friendlier hints. */
export function checkDriveLink(value) {
  if (!value.trim()) return "";
  if (isDriveFolderLink(value)) return "That's a folder link. Open the PDF in Drive and use Share → Copy link for the file itself.";
  if (!driveFileIdFromLink(value)) return "Paste a Google Drive file link, e.g. https://drive.google.com/file/d/…/view";
  return "";
}

export const docFileUrl = (cert, doc) => (doc === "certificate" ? cert.fileUrl : cert.documents?.[doc]?.fileUrl) || "";
const DOC_LABEL = { certificate: "Certificate", offer: "Offer letter", lor: "Letter of recommendation" };

/** Paste / change / remove the Google Drive link of one of an intern's PDFs. */
export function DriveLinkForm({ cert, doc = "certificate", onSaved, allowRemove = false }) {
  const current = docFileUrl(cert, doc);
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setValue(current); setError(""); }, [cert.id, current]);

  const send = async (url) => {
    setBusy(true); setError("");
    try {
      const { certificate } = await api("certificates", { method: "PATCH", body: { id: cert.id, action: "set-file", doc, url } });
      onSaved(certificate);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const save = (e) => {
    e.preventDefault();
    if (!value.trim()) return setError("Paste the Drive link of the uploaded PDF.");
    const problem = checkDriveLink(value);
    if (problem) return setError(problem);
    send(value.trim());
  };

  return (
    <form className="st-link-form" onSubmit={save}>
      <input
        className="field-input"
        value={value}
        onChange={(e) => { setValue(e.target.value); setError(""); }}
        placeholder="https://drive.google.com/file/d/…/view"
        aria-label={`Google Drive link of the ${DOC_LABEL[doc].toLowerCase()} PDF`}
      />
      <button className="btn btn-primary btn-sm" disabled={busy || value.trim() === current}>
        {busy ? <Loader2 size={14} className="st-spin" /> : <Link2 size={14} />} {current ? "Update" : "Save link"}
      </button>
      {allowRemove && current && (
        <button type="button" className="btn btn-ghost btn-sm st-danger" disabled={busy}
          onClick={() => window.confirm(`Remove this link? The verification page will stop showing the ${DOC_LABEL[doc].toLowerCase()}.`) && send("")}>
          <X size={14} /> Remove
        </button>
      )}
      {current && <a className="st-link" style={{ alignSelf: "center" }} href={current} target="_blank" rel="noopener noreferrer">open <ExternalLink size={11} /></a>}
      {error && <p className="st-error st-small" style={{ flexBasis: "100%", margin: 0 }}>{error}</p>}
    </form>
  );
}

/**
 * Documents panel for an existing intern: edit offer/LOR details, download
 * all three PDFs, and paste their Drive links.
 */
export function DocumentsEditor({ cert, onChange, onClose }) {
  const [docs, setDocs] = useState(() => documentsFromRecord(cert.documents));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const intern = { name: cert.name, role: cert.role, project: cert.project };

  /** Saves the letter details (with default dates for the letter being made) and returns the updated record. */
  const persist = async (kind) => {
    const next = kind ? withLetterDates(docs, cert, { offer: kind === "offer", lor: kind === "lor" }) : docs;
    const { certificate } = await api("certificates", { method: "PATCH", body: { id: cert.id, action: "set-documents", documents: next } });
    setDocs(documentsFromRecord(certificate.documents));
    onChange(certificate);
    return certificate;
  };
  const run = (key, fn) => async () => {
    setBusy(key); setError(""); setSaved(false);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(""); }
  };

  return (
    <div className="st-docs">
      <section className="st-docs-col">
        <h3 className="st-docs-h">Certificate</h3>
        <button className="btn btn-outline btn-primary btn-sm" onClick={run("cert", async () => downloadPdfBytes(await buildCertificatePdfBytes(cert), cert))} disabled={!!busy}>
          {busy === "cert" ? <Loader2 size={14} className="st-spin" /> : <FileDown size={14} />} Download certificate
        </button>
        <span className="st-hint">Drive link (shown and previewed on the verify page):</span>
        <DriveLinkForm cert={cert} doc="certificate" onSaved={onChange} allowRemove />
      </section>

      <section className="st-docs-col">
        <h3 className="st-docs-h">Offer letter</h3>
        <OfferFields value={docs.offer} onChange={(offer) => setDocs((d) => ({ ...d, offer }))} />
        <button className="btn btn-outline btn-primary btn-sm" onClick={run("offer", async () => downloadLetter("offer", await persist("offer")))} disabled={!!busy}>
          {busy === "offer" ? <Loader2 size={14} className="st-spin" /> : <FileDown size={14} />} Save &amp; download offer letter
        </button>
        <span className="st-hint">Drive link:</span>
        <DriveLinkForm cert={cert} doc="offer" onSaved={onChange} allowRemove />
      </section>

      <section className="st-docs-col">
        <h3 className="st-docs-h">Letter of recommendation</h3>
        <LorFields value={docs.lor} onChange={(lor) => setDocs((d) => ({ ...d, lor }))} intern={intern} />
        <button className="btn btn-outline btn-primary btn-sm" onClick={run("lor", async () => downloadLetter("lor", await persist("lor")))} disabled={!!busy}>
          {busy === "lor" ? <Loader2 size={14} className="st-spin" /> : <FileDown size={14} />} Save &amp; download LOR
        </button>
        <span className="st-hint">Drive link:</span>
        <DriveLinkForm cert={cert} doc="lor" onSaved={onChange} allowRemove />
      </section>

      <div className="st-docs-foot">
        <button className="btn btn-ghost btn-sm" onClick={run("save", async () => { await persist(null); setSaved(true); })} disabled={!!busy}>
          {busy === "save" ? <Loader2 size={14} className="st-spin" /> : <Save size={14} />} Save details only
        </button>
        {saved && <span className="st-hint" style={{ margin: 0 }}>Saved</span>}
        {error && <span className="st-error st-small" style={{ margin: 0 }}>{error}</span>}
        <button className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
