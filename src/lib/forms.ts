// 지문에서 고급 어휘(변화형 포함)를 찾아 굵게 표시할 형태를 정한다.
// 서버(저장·엑셀 등록)와 브라우저(미리 보기)에서 같이 쓴다. 처음 지문 데이터를 만든 규칙과 같다.

const STOP = new Set(["a", "an", "the", "of", "with", "be", "on", "to", "in", "for", "and", "way"]);
/** 규칙대로 변하지 않는 단어 */
export const IRREG: Record<string, string[]> = {
  levy: ["levied", "levies"], undertake: ["undertook", "undertake", "undertakes"], misunderstand: ["misunderstood"],
  bear: ["borne"], forgo: ["forgoes", "forgo", "forwent"], "rely on": ["relied"], fungi: ["fungi"], bacteria: ["bacteria"],
  craftsman: ["craftsmen", "craftsman"],
};

function stem(w: string) {
  w = w.toLowerCase();
  for (const suf of ["ication", "ation", "ition", "ically", "ally", "ness", "ment", "ity", "ies", "ied", "ing", "ed", "es", "ly", "y", "e", "s"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length);
  }
  return w.slice(0, Math.max(4, w.length - 2));
}

function infl(w: string) {
  const out = new Set([w, w + "s", w + "es", w + "ed", w + "d", w + "ing", w + "'s", w + "er", w + "ers"]);
  if (w.endsWith("e")) { out.add(w.slice(0, -1) + "ing"); out.add(w.slice(0, -1) + "ed"); }
  if (w.endsWith("y")) { out.add(w.slice(0, -1) + "ies"); out.add(w.slice(0, -1) + "ied"); }
  const v = "aeiou";
  if (w.length > 2 && !"aeiouwy".includes(w.at(-1)!) && v.includes(w.at(-2)!) && !v.includes(w.at(-3)!)) {
    out.add(w + w.at(-1) + "ed"); out.add(w + w.at(-1) + "ing");
  }
  return out;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sorted = (s: Set<string>) => [...s].sort();

/** 지문(body)에서 단어(word)가 실제로 나온 형태들. 못 찾으면 빈 배열. */
export function findForms(word: string, body: string): string[] {
  const w = word.trim();
  const toks = body.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  const irr = IRREG[w.toLowerCase()];
  if (irr) return sorted(new Set(toks.filter((t) => irr.includes(t.toLowerCase()))));
  const words = w.split(/\s+/);
  if (words.length > 1) {
    const parts = (w.toLowerCase().match(/[a-z-]+/g) ?? []).filter((p) => !STOP.has(p));
    const key = parts.reduce((a, b) => (b.length > a.length ? b : a), "");
    const pat = "\\b" + words.map((x) => (STOP.has(x.toLowerCase()) ? esc(x) : esc(stem(x)) + "[a-z-]*")).join("\\s+") + "\\b";
    const out = new Set<string>();
    for (const m of body.matchAll(new RegExp(pat, "gi"))) out.add(m[0]);
    if (!out.size && key) { const st = stem(key); toks.filter((t) => t.toLowerCase().startsWith(st)).forEach((t) => out.add(t)); }
    return sorted(out);
  }
  const f = infl(w.toLowerCase());
  return sorted(new Set(toks.filter((t) => f.has(t.toLowerCase()))));
}

/** 지문 단어 수 */
export const countWords = (body: string) => body.split(/\s+/).filter(Boolean).length; // 띄어쓰기 기준 (처음 데이터와 같은 규칙)
