"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import BoldPassage from "@/components/BoldPassage";
import { countWords, findForms } from "@/lib/forms";
import { resetPassageAudio, savePassage } from "@/app/actions/passages";

type V = { word: string; pos: string; meaning: string; example: string; example_ko: string; manualForms: string[] | null };
type Props = {
  setId: string; setLabel: string; day: number;
  initial: { title: string; field: string; body: string; teacherNote: string; vocab: V[] };
  audio: { url: string; uploaded: boolean };
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function present(forms: string[], body: string) {
  const out = new Set<string>();
  for (const f of forms) { const m = body.match(new RegExp(`\\b${esc(f)}\\b`, "i")); if (m) out.add(m[0]); }
  return [...out].sort();
}

export default function PassageEditor({ setId, setLabel, day, initial, audio }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [field, setField] = useState(initial.field);
  const [body, setBody] = useState(initial.body);
  const [note, setNote] = useState(initial.teacherNote);
  const [vocab, setVocab] = useState<V[]>(() => {
    const v = [...initial.vocab];
    while (v.length < 10) v.push({ word: "", pos: "", meaning: "", example: "", example_ko: "", manualForms: null });
    return v.slice(0, 10);
  });
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error" | "warn"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [assignTo, setAssignTo] = useState(0);
  const preview = useRef<HTMLDivElement>(null);
  const [aMsg, setAMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // 단어마다 지문에서 굵게 표시할 형태 (직접 지정한 것이 있으면 그것)
  const computed = useMemo(() => vocab.map((v) => (v.manualForms ? present(v.manualForms, body) : v.word.trim() ? findForms(v.word, body) : [])), [vocab, body]);
  const missing = vocab.map((v, i) => (v.word.trim() && !computed[i].length ? i : -1)).filter((i) => i >= 0);
  const pv = vocab.map((v, i) => ({ id: String(i), word: v.word || "(빈 칸)", meaning: v.meaning, forms: computed[i] })).filter((v, i) => vocab[i].word.trim());

  function edit(i: number, patch: Partial<V>) {
    setVocab((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
    setDirty(true);
  }

  function assignSelection() {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? "";
    if (!text || !preview.current || !sel?.anchorNode || !preview.current.contains(sel.anchorNode)) {
      setMsg({ kind: "warn", text: "아래 미리 보기 지문에서 굵게 표시할 글자를 먼저 마우스로 끌어 고르세요." });
      return;
    }
    if (text.length > 60 || /[.!?]\s/.test(text)) { setMsg({ kind: "warn", text: "단어나 짧은 구만 골라 주세요." }); return; }
    const v = vocab[assignTo];
    const base = v.manualForms ?? computed[assignTo];
    edit(assignTo, { manualForms: [...new Set([...base, text])] });
    setMsg({ kind: "ok", text: `‘${text}’를 ${assignTo + 1}번 ‘${v.word}’의 굵게 표시에 넣었어요.` });
    sel.removeAllRanges();
  }

  function save() {
    setMsg(null);
    start(async () => {
      const r = await savePassage({
        setId, day, title, field, body, teacherNote: note,
        vocab: vocab.map((v) => ({ word: v.word, pos: v.pos, meaning: v.meaning, example: v.example, example_ko: v.example_ko, manualForms: v.manualForms })),
      });
      if (!r.ok) { setMsg({ kind: "error", text: r.error }); return; }
      setDirty(false);
      setMsg({ kind: r.message.includes("못 찾은") ? "warn" : "ok", text: r.message });
      router.refresh();
    });
  }

  async function upload(f: File) {
    setAMsg(null); setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", f); fd.append("set", setId); fd.append("day", String(day));
      const res = await fetch("/api/passage-audio", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "올리지 못했어요.");
      setAMsg({ kind: "ok", text: "새 음성을 올렸어요. 이제 학생들은 이 음성을 들어요." });
      router.refresh();
    } catch (e) {
      setAMsg({ kind: "error", text: (e as Error).message });
    } finally { setUploading(false); }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>{setLabel} {day}일차</h2>
        <div className="grid2">
          <label>제목<input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label>
          <label>주제 분야<input value={field} onChange={(e) => { setField(e.target.value); setDirty(true); }} placeholder="예: 과학, 경제" /></label>
        </div>
        <label>지문 (문단은 줄을 바꿔 구분) <span className="small muted">· {countWords(body)} words</span>
          <textarea lang="en" rows={12} value={body} onChange={(e) => { setBody(e.target.value); setDirty(true); }} />
        </label>
        <label>교사용 해설 <span className="small muted">(선생님 화면에만 보여요: 핵심 구문, 지도 포인트 등)</span>
          <textarea rows={4} value={note} onChange={(e) => { setNote(e.target.value); setDirty(true); }} />
        </label>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>고급 어휘 10개</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          단어를 적으면 지문에서 변화형까지 자동으로 찾아 굵게 표시해요. 못 찾은 단어는 <span style={{ color: "var(--bad)" }}>빨간색</span>으로 알려 줘요.
          이미 학생들이 푼 날의 단어를 바꾸면 그 학생들 기록에도 새 단어로 보여요.
        </p>
        <div className="table-wrap">
          <table className="vocab-edit">
            <thead><tr><th>#</th><th>단어</th><th>품사</th><th>뜻</th><th>예문</th><th>예문 해석</th><th>굵게 표시</th></tr></thead>
            <tbody>
              {vocab.map((v, i) => (
                <tr key={i} className={missing.includes(i) ? "miss-row" : undefined}>
                  <td>{i + 1}</td>
                  <td><input lang="en" value={v.word} onChange={(e) => edit(i, { word: e.target.value })} aria-label={`${i + 1}번 단어`} /></td>
                  <td><input value={v.pos} onChange={(e) => edit(i, { pos: e.target.value })} style={{ width: 48 }} aria-label={`${i + 1}번 품사`} /></td>
                  <td><input value={v.meaning} onChange={(e) => edit(i, { meaning: e.target.value })} aria-label={`${i + 1}번 뜻`} /></td>
                  <td><textarea lang="en" rows={2} value={v.example} onChange={(e) => edit(i, { example: e.target.value })} aria-label={`${i + 1}번 예문`} /></td>
                  <td><textarea rows={2} value={v.example_ko} onChange={(e) => edit(i, { example_ko: e.target.value })} aria-label={`${i + 1}번 예문 해석`} /></td>
                  <td className="forms-cell">
                    {computed[i].length ? computed[i].map((f) => (
                      <span key={f} className="chip small">
                        {f}
                        {v.manualForms && <button type="button" aria-label={`${f} 빼기`} onClick={() => edit(i, { manualForms: (v.manualForms ?? []).filter((x) => x.toLowerCase() !== f.toLowerCase()) })}>×</button>}
                      </span>
                    )) : v.word.trim() ? <span className="badge miss">지문에서 못 찾음</span> : null}
                    {v.manualForms && <button type="button" className="btn small ghost" onClick={() => edit(i, { manualForms: null })}>자동으로</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {missing.length > 0 && (
          <div className="msg warn">
            지문에서 못 찾은 단어: <b>{missing.map((i) => vocab[i].word).join(", ")}</b>. 아래 미리 보기에서 해당 부분을 끌어 골라 직접 지정하거나, 단어를 지문에 나온 형태로 고쳐 주세요.
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>미리 보기 <span className="small muted">· 학생 화면과 똑같아요</span></h2>
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="small">지문에서 글자를 끌어 고른 뒤</span>
          <select value={assignTo} onChange={(e) => setAssignTo(Number(e.target.value))} style={{ width: "auto" }} aria-label="지정할 단어">
            {vocab.map((v, i) => <option key={i} value={i}>{i + 1}. {v.word || "(빈 칸)"}</option>)}
          </select>
          <button type="button" className="btn small" onMouseDown={(e) => e.preventDefault()} onClick={assignSelection}>선택한 부분을 굵게 표시</button>
        </div>
        <div ref={preview}><BoldPassage body={body} vocab={pv} showMeaning /></div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>지문 음성</h2>
        <p className="small muted" style={{ marginTop: 0 }}>{audio.uploaded ? "직접 올린 음성을 쓰고 있어요." : "사이트에 들어 있는 AI 음성을 쓰고 있어요."}</p>
        <audio controls preload="none" src={audio.url} style={{ width: "100%" }} />
        <div className="row" style={{ marginTop: 8 }}>
          <label className="btn small secondary" style={{ margin: 0 }}>
            {uploading ? "올리는 중…" : "음성 파일 올리기 (mp3·m4a·wav, 4MB 이하)"}
            <input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,.mp3,.m4a,.wav" hidden disabled={uploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </label>
          {audio.uploaded && (
            <button type="button" className="btn small ghost" disabled={pending} onClick={() => start(async () => {
              const r = await resetPassageAudio(setId, day);
              setAMsg(r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error });
              router.refresh();
            })}>AI 음성으로 되돌리기</button>
          )}
        </div>
        {aMsg && <div className={"msg " + aMsg.kind}>{aMsg.text}</div>}
      </div>

      <div className="save-bar">
        {msg && <div className={"msg " + msg.kind} style={{ margin: 0, flex: 1 }}>{msg.text}</div>}
        {!msg && dirty && <span className="small muted" style={{ flex: 1 }}>저장하지 않은 변경 내용이 있어요.</span>}
        {!msg && !dirty && <span style={{ flex: 1 }} />}
        <button className="btn" disabled={pending} onClick={save}>{pending ? "저장 중…" : "저장"}</button>
      </div>
    </div>
  );
}
