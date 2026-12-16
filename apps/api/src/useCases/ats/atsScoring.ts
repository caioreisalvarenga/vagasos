export type CvLang = "pt" | "en";

const PT_MARKERS = /\b(de|da|do|para|com|que|uma|em|nao|não|vagas|experiência|requisitos|empresa)\b/g;
const EN_MARKERS = /\b(the|and|for|with|you|will|experience|requirements|team|work|remote)\b/g;

export function detectCvLang(text: string): CvLang {
  const t = text.toLowerCase();
  const ptHits = (t.match(PT_MARKERS) || []).length;
  const enHits = (t.match(EN_MARKERS) || []).length;
  return enHits > ptHits ? "en" : "pt";
}

export function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9à-ÿ+#. ]/gi, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);
}

export function scoreCvAgainstJob(jobText: string, cvTokens: Set<string>): number {
  const jobTokens = normalizeTokens(jobText);
  if (jobTokens.length === 0) return 0;
  const jobSet = new Set(jobTokens);
  let hits = 0;
  for (const t of jobSet) if (cvTokens.has(t)) hits++;
  const ratio = hits / Math.min(jobSet.size, 120);
  return Math.max(0, Math.min(100, Math.round(ratio * 100)));
}

export function pickPreferredResume(jobText: string, baseResumePt: string, baseResumeEn: string): { text: string; lang: CvLang } | null {
  const pt = baseResumePt.trim();
  const en = baseResumeEn.trim();
  if (!pt && !en) return null;
  const lang = detectCvLang(jobText);
  if (lang === "en") return { text: en || pt, lang: en ? "en" : "pt" };
  return { text: pt || en, lang: pt ? "pt" : "en" };
}
