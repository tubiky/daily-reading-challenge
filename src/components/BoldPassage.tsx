"use client";

import { useMemo, useRef, useState } from "react";

export type PV = { id: string; word: string; meaning: string; forms: string[] };

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 지문을 보여 주면서 그날의 고급 어휘를 굵게 표시한다.
 * showMeaning=false 이면 (해석 단계) 굵게 표시만 하고 뜻은 보여 주지 않는다.
 */
export default function BoldPassage({ body, vocab, showMeaning }: { body: string; vocab: PV[]; showMeaning: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const parts = useMemo(() => {
    const map = new Map<string, PV>();
    for (const v of vocab) for (const f of v.forms) map.set(f.toLowerCase(), v);
    const keys = [...map.keys()].sort((a, b) => b.length - a.length);
    if (!keys.length) return [{ text: body }];
    const re = new RegExp(`\\b(${keys.map(escape).join("|")})\\b`, "gi");
    const out: { text: string; v?: PV }[] = [];
    let last = 0;
    for (const m of body.matchAll(re)) {
      const i = m.index ?? 0;
      if (i > last) out.push({ text: body.slice(last, i) });
      out.push({ text: m[0], v: map.get(m[0].toLowerCase()) });
      last = i + m[0].length;
    }
    if (last < body.length) out.push({ text: body.slice(last) });
    return out;
  }, [body, vocab]);

  function jump(id: string) {
    const el = root.current?.querySelector<HTMLElement>(`[data-vid="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }

  return (
    <div>
      <div className="vocab-notice">
        <span>
          <strong>굵은 글씨</strong>는 꼭 외워야 할 오늘의 고급 어휘예요 ({vocab.length}개)
        </span>
        {vocab.map((v) => (
          <button type="button" key={v.id} className="chip" onClick={() => jump(v.id)}>
            {v.word}
          </button>
        ))}
      </div>
      <div className="passage" ref={root} lang="en">
        {parts.map((p, i) =>
          p.v ? (
            <span
              key={i}
              data-vid={p.v.id}
              className={"vw" + (showMeaning ? " tappable" : "")}
              onClick={showMeaning ? () => setOpen(open === `${i}` ? null : `${i}`) : undefined}
            >
              {p.text}
              {showMeaning && open === `${i}` && (
                <span className="tip" lang="ko">
                  <b>{p.v.word}</b> {p.v.meaning}
                </span>
              )}
            </span>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
      </div>
      {showMeaning && <p className="small muted">굵은 단어를 누르면 뜻을 볼 수 있어요.</p>}
    </div>
  );
}
