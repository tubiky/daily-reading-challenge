"use client";
import { useState, useTransition } from "react";
import readXlsxFile from "read-excel-file/browser";
import { importVocab, type ImportPreview, type ImportRow } from "@/app/actions/passages";

type SetInfo = { id: string; label: string; grade: number; vacation: string };

/** ‘1학년 겨울’, ‘1학년 겨울방학’, ‘g1-winter’ 같은 세트 이름을 세트 id로 */
function setIdOf(raw: unknown, sets: SetInfo[]) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const direct = sets.find((x) => x.id === s);
  if (direct) return direct.id;
  const m = s.match(/([1-3])\s*학년\s*(여름|겨울)/);
  if (!m) return null;
  return sets.find((x) => x.grade === Number(m[1]) && x.vacation === (m[2] === "여름" ? "summer" : "winter"))?.id ?? null;
}

const HEAD: Record<string, keyof ImportRow> = { 세트: "set", 일차: "day", 번호: "ord", 단어: "word", 품사: "pos", 뜻: "meaning", 예문: "example", "예문 해석": "example_ko" };

/** 엑셀의 모든 시트를 읽어 단어 행으로. 시트에 ‘세트’ 열이 없으면 시트 이름을 세트로 본다. */
async function parse(file: File, sets: SetInfo[]) {
  const sheets = await readXlsxFile(file);
  const rows: ImportRow[] = [];
  const notes: string[] = [];
  const hasAll = sheets.some((s) => s.sheet === "전체");
  for (const { sheet, data } of sheets) {
    // ‘전체’ 시트가 있으면 그것만 읽는다 (세트별 시트와 중복이라서)
    if (hasAll && sheet !== "전체") continue;
    const hi = data.findIndex((r) => r.some((c) => String(c ?? "").trim() === "단어") && r.some((c) => String(c ?? "").trim() === "뜻"));
    if (hi < 0) continue;
    const cols = data[hi].map((c) => HEAD[String(c ?? "").trim()]);
    const sheetSet = setIdOf(sheet, sets);
    for (const r of data.slice(hi + 1)) {
      const o: Partial<Record<keyof ImportRow, unknown>> = {};
      cols.forEach((k, i) => { if (k) o[k] = r[i]; });
      if (!o.word && !o.meaning) continue;
      const set = o.set !== undefined ? setIdOf(o.set, sets) : sheetSet;
      if (!set) { notes.push(`‘${sheet}’ 시트: 세트를 알 수 없는 줄이 있어요 (${String(o.set ?? sheet)}).`); continue; }
      rows.push({
        set, day: Number(o.day), ord: Number(o.ord), word: String(o.word ?? ""), pos: String(o.pos ?? ""),
        meaning: String(o.meaning ?? ""), example: String(o.example ?? ""), example_ko: String(o.example_ko ?? ""),
      });
    }
  }
  return { rows, notes: [...new Set(notes)] };
}

export default function ImportVocab({ sets }: { sets: SetInfo[] }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error" | "warn"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const label = (id: string) => sets.find((s) => s.id === id)?.label ?? id;

  async function onFile(f: File) {
    setMsg(null); setPreview(null); setRows(null); setFileName(f.name);
    try {
      const r = await parse(f, sets);
      setNotes(r.notes);
      if (!r.rows.length) { setMsg({ kind: "error", text: "엑셀에서 ‘단어’·‘뜻’ 열이 있는 표를 찾지 못했어요." }); return; }
      setRows(r.rows);
      start(async () => setPreview(await importVocab(r.rows, false)));
    } catch (e) {
      setMsg({ kind: "error", text: "엑셀 파일을 읽지 못했어요. (.xlsx 파일인지 확인해 주세요) " + (e as Error).message });
    }
  }

  function apply() {
    if (!rows) return;
    start(async () => {
      const r = await importVocab(rows, true);
      if (!r.ok) { setMsg({ kind: "error", text: r.error }); return; }
      setMsg({ kind: "ok", text: `등록했어요. 지문 ${r.passages}편의 단어 중 ${r.changed}개가 바뀌었어요.` });
      setPreview(null); setRows(null);
    });
  }

  return (
    <div className="card">
      <label className="btn secondary" style={{ display: "inline-block", margin: 0 }}>
        엑셀 파일 고르기 (.xlsx)
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </label>
      {fileName && <span className="small muted" style={{ marginLeft: 8 }}>{fileName}</span>}
      {pending && !preview && <p className="small muted">읽는 중…</p>}
      {msg && <div className={"msg " + msg.kind}>{msg.text}</div>}
      {notes.map((n) => <div key={n} className="msg warn small">{n}</div>)}

      {preview && !preview.ok && <div className="msg error">{preview.error}</div>}
      {preview?.ok && (
        <div style={{ marginTop: 12 }}>
          <h3 style={{ margin: "0 0 6px" }}>미리 보기</h3>
          <p>지문 <b>{preview.passages}</b>편 · 단어 <b>{preview.words}</b>개 중 <b>{preview.changed}</b>개가 바뀌어요.</p>
          {preview.errors.length > 0 && (
            <div className="msg error">
              <b>고쳐야 할 부분 {preview.errors.length}개</b> (이 부분이 있으면 등록되지 않아요)
              <ul className="small">{preview.errors.slice(0, 30).map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          {preview.missing.length > 0 && (
            <div className="msg warn">
              <b>지문에서 못 찾는 단어 {preview.missing.length}개</b> — 등록은 되지만 지문에 굵게 표시되지 않아요. 등록 후 ‘이 지문 수정’에서 직접 지정할 수 있어요.
              <ul className="small">{preview.missing.slice(0, 30).map((m) => <li key={m.set + m.day + m.word}>{label(m.set)} {m.day}일차: {m.word}</li>)}</ul>
            </div>
          )}
          {preview.changes.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead><tr><th>세트</th><th>일차</th><th>번호</th><th>지금</th><th>바뀔 내용</th></tr></thead>
                <tbody>
                  {preview.changes.map((c) => (
                    <tr key={c.set + c.day + c.ord}><td>{label(c.set)}</td><td>{c.day}</td><td>{c.ord}</td><td className="muted">{c.before}</td><td><b>{c.after}</b></td></tr>
                  ))}
                </tbody>
              </table>
              {preview.changed > preview.changes.length && <p className="small muted">…외 {preview.changed - preview.changes.length}개</p>}
            </div>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" disabled={pending || preview.errors.length > 0 || preview.changed === 0} onClick={apply}>
              {preview.changed === 0 ? "바뀌는 단어가 없어요" : `단어 ${preview.changed}개 등록`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
