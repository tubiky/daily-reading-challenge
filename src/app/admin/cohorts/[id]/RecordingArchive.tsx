"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { downloadZip } from "client-zip";
import { deleteCohortRecordings, markRecordingsDownloaded } from "@/app/actions/recordings";

type Manifest = { title: string; files: { name: string; url: string }[]; generatedAt: string };
type SaveFilePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) =>
  Promise<{ createWritable: () => Promise<WritableStream> }>;

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
}

export default function RecordingArchive({ cohortId, title, count, downloadedAt, deletedAt }: {
  cohortId: string; title: string; count: number; downloadedAt: string | null; deletedAt: string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "working" | "done">("idle");
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [msg, setMsg] = useState<{ kind: "ok" | "error" | "warn"; text: string } | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();

  async function download() {
    setMsg(null); setDone(0);
    const res = await fetch(`/api/cohorts/${cohortId}/recordings`);
    const m: Manifest & { error?: string } = await res.json();
    if (!res.ok) { setMsg({ kind: "error", text: m.error || "목록을 받지 못했어요." }); return; }
    if (!m.files.length) { setMsg({ kind: "warn", text: "내려받을 녹음이 없어요." }); return; }
    setTotal(m.files.length);
    const zipName = `${m.title.replace(/[\\/:*?"<>|]+/g, "_")}_녹음.zip`;

    // 크롬 등은 파일을 바로 디스크에 쓰도록 저장 위치를 먼저 묻는다 (용량이 커도 메모리 걱정 없음)
    const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
    let writable: WritableStream | null = null;
    if (picker) {
      try {
        const h = await picker({ suggestedName: zipName, types: [{ description: "ZIP 파일", accept: { "application/zip": [".zip"] } }] });
        writable = await h.createWritable();
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // 사용자가 취소
      }
    }
    setPhase("working");
    let failed = 0;
    async function* entries() {
      for (const f of m.files) {
        let r: Response | null = null;
        for (let attempt = 0; attempt < 3 && !r?.ok; attempt++) {
          try { r = await fetch(f.url); } catch { r = null; }
        }
        if (r?.ok) yield { name: f.name, input: r };
        else failed++;
        setDone((n) => n + 1);
      }
    }
    try {
      const zip = downloadZip(entries());
      if (writable) {
        await zip.body!.pipeTo(writable);
      } else {
        const blob = await zip.blob();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = zipName;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      }
      if (failed) {
        setMsg({ kind: "warn", text: `녹음 ${m.files.length - failed}개를 받았고 ${failed}개는 받지 못했어요. 다시 시도해 주세요.` });
      } else {
        await markRecordingsDownloaded(cohortId, m.generatedAt);
        setMsg({ kind: "ok", text: `녹음 ${m.files.length}개를 ‘${zipName}’로 저장했어요. 학생별 폴더로 나뉘어 있어요.` });
        router.refresh();
      }
    } catch (e) {
      setMsg({ kind: "error", text: "내려받기가 중간에 멈췄어요. 다시 시도해 주세요. (" + (e as Error).message + ")" });
    } finally {
      setPhase("done");
    }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>녹음 내려받기</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        회차 전체 녹음을 zip 파일 하나로 받아요. 학생마다 <b>학번_이름</b> 폴더, 파일은 <b>날짜_일차</b> 이름이에요. (예: 10101_홍길동/2027-01-04_01일차.webm)
      </p>
      <div className="row">
        <button className="btn" onClick={download} disabled={phase === "working" || count === 0}>
          {phase === "working" ? `받는 중… ${done}/${total}` : `녹음 ${count}개 zip으로 받기`}
        </button>
        {downloadedAt && <span className="small muted">마지막으로 받은 때: {fmt(downloadedAt)}</span>}
      </div>
      {phase === "working" && (
        <div className="bar" style={{ marginTop: 8 }}><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
      )}
      {phase === "working" && <p className="small muted">받는 동안 이 화면을 닫지 마세요.</p>}
      {msg && <div className={"msg " + msg.kind}>{msg.text}</div>}
      {deletedAt && <p className="small muted">서버 녹음을 {fmt(deletedAt)}에 지웠어요. 지운 뒤에 올라온 녹음만 남아 있어요.</p>}

      {count > 0 && (
        <details style={{ marginTop: 10 }} open={askDelete} onToggle={(e) => setAskDelete((e.target as HTMLDetailsElement).open)}>
          <summary className="small">회차가 끝나 보관을 마쳤다면: 서버의 녹음 지우기</summary>
          {!downloadedAt ? (
            <p className="small msg warn">먼저 위 버튼으로 녹음을 내려받아 보관해야 지울 수 있어요.</p>
          ) : (
            <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
              <p className="small" style={{ margin: 0 }}>
                저장 공간을 비우기 위해 서버의 녹음 파일을 지워요. <b>지운 녹음은 되살릴 수 없어요.</b> 내려받은 zip 파일을 열어 녹음이 잘 들어 있는지 먼저 확인하세요.
                해석·단어 기록과 피드백은 그대로 남아요.
              </p>
              <label className="small" style={{ margin: 0 }}>확인을 위해 회차 이름 <b>{title}</b> 을(를) 그대로 입력하세요.</label>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={title} />
              <div>
                <button className="btn danger small" disabled={pending || typed.trim() !== title.trim()} onClick={() => start(async () => {
                  const r = await deleteCohortRecordings(cohortId, typed);
                  setMsg({ kind: r.ok ? "ok" : "error", text: r.message });
                  if (r.ok) { setTyped(""); setAskDelete(false); router.refresh(); }
                })}>서버 녹음 지우기</button>
              </div>
            </div>
          )}
        </details>
      )}
    </div>
  );
}
