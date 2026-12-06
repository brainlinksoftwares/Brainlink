/**
 * Wording helpers for the offer letter and letter of recommendation.
 * Pure functions, shared by the PDF builder and the Studio form (for
 * placeholders / "use standard wording"). Text is pronoun-free: it refers to
 * the intern by first name.
 */

export const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/** Role without the word "Intern"/"Internship", e.g. "Web Developer Intern" → "Web Developer". */
export const roleWithoutIntern = (role) =>
  String(role || "").replace(/\binternship\b|\bintern\b/gi, "").replace(/\s{2,}/g, " ").replace(/[\s,–-]+$/, "").trim();

export function defaultLorWork(c) {
  const f = firstName(c.name);
  return `${f} contributed to live product and client work${c.project ? ` on ${String(c.project).trim()}` : ""}, taking ownership of assigned tasks, building features carefully and collaborating closely with the team to deliver them on schedule.`;
}

export function defaultLorQualities(c) {
  const f = firstName(c.name);
  return `${f} was dependable and eager to learn, approached problems thoughtfully, communicated clearly, welcomed feedback and worked productively with colleagues.`;
}

export function defaultRecommendFor(c) {
  const r = roleWithoutIntern(c.role);
  return r ? `${r.toLowerCase()} and related roles` : "software and technology roles";
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const word = (n) => (n <= 12 ? NUMBER_WORDS[n] : String(n));
const plural = (n, unit) => `${word(n)} ${unit}${n === 1 ? "" : "s"}`;

/** "2026-08-26" → "2026-11-01" ⇒ "two months and six days". */
export function durationText(start, end) {
  const p = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? [+m[1], +m[2] - 1, +m[3]] : null; };
  const a = p(start), b = p(end);
  if (!a || !b) return "";
  const utc = (y, m, d) => Date.UTC(y, m, d);
  const endT = utc(...b);
  let months = 0;
  // Count whole months while the same day-of-month is still on or before the end date.
  while (true) {
    const next = new Date(utc(a[0], a[1] + months + 1, 1));
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    const candidate = utc(next.getUTCFullYear(), next.getUTCMonth(), Math.min(a[2], lastDay));
    if (candidate > endT) break;
    months++;
  }
  const base = new Date(utc(a[0], a[1] + months, 1));
  const baseLast = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const baseT = utc(base.getUTCFullYear(), base.getUTCMonth(), Math.min(a[2], baseLast));
  const days = Math.round((endT - baseT) / 86400000);
  if (months && days) return `${plural(months, "month")} and ${plural(days, "day")}`;
  if (months) return plural(months, "month");
  return plural(days, "day");
}

/** "5000" → "INR 5,000" (Indian digit grouping). The fonts have no ₹ glyph. */
export function formatStipend(amount) {
  const n = Number(String(amount || "").replace(/[^\d.]/g, ""));
  return n > 0 ? `INR ${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "";
}

export const WORK_MODES = ["Remote", "On-site", "Hybrid"];
