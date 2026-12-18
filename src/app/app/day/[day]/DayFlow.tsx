"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import BoldPassage from "@/components/BoldPassage";
import { completeRead, markListened, startTranslation, submitTranslation, submitVocab } from "@/app/actions/student";
import type { TypingStats } from "@/lib/suspicion";
import type { VocabAnswers } from "@/lib/data";

type V = { id: string; word: string; pos: string; meaning: string; forms: string[]; example: string; exampleKo: string | null };
type Rec = {
  listen: boolean; read: boolean; hasRecording: boolean; recordingUrl: string | null; translationStarted: boolean;
  translation: string | null; vocabAnswers: VocabAnswers | null; vocabScore: number | null; completed: boolean; late: boolean;
};
type Props = {
  enrollmentId: string; day: number; readOnly: boolean;
  passage: { body: string; audioUrl: string | null };
  vocab: V[]; rec: Rec;
};
type Step = "listen" | "read" | "translate" | "vocab";

export default function DayFlow(p: Props) {
  const r = p.rec;
  const firstOpen: Step = !r.listen ? "listen" : !r.read ? "read" : !r.translation ? "translate" : "vocab";
  const [step, setStep] = useState<Step>(firstOpen);
  useEffect(() => setStep(firstOpen), [firstOpen]);
  const ctx = { enrollmentId: p.enrollmentId, day: p.day };
  const unlocked: Record<Step, boolean> = { listen: true, read: r.listen, translate: r.read, vocab: !!r.translation };
  const done: Record<Step, boolean> = { listen: r.listen, read: r.read, translate: !!r.translation, vocab: !!r.vocabAnswers };
  const names: [Step, string][] = [["listen", "1. 듣기"], ["read", "2. 소리 내어 읽기"], ["translate", "3. 해석"], ["vocab", "4. 단어 (도전)"]];

  return (
    <>
      <div className="steps" role="tablist">
        {names.map(([k, t]) => (
          <button
            key={k} type="button" role="tab" aria-selected={step === k} disabled={!unlocked[k]}
            className={"step" + (done[k] ? " done" : "") + (step === k ? " current" : "") + (!unlocked[k] ? " locked" : "")}
            onClick={() => unlocked[k] && setStep(k)}
          >
            <b>{t}</b>{done[k] ? "완료" : unlocked[k] ? "할 차례" : "잠김"}
          </button>
        ))}
      </div>
      {r.completed && (
        <div className="msg ok">
          오늘의 독해를 {r.late ? "지각 " : ""}완료했어요!{r.vocabAnswers ? " 심화까지 완료!" : " 단어 테스트에 도전해 보세요."}
        </div>
      )}
      {step === "listen" && <Listen {...p} ctx={ctx} onDone={() => setStep("read")} />}
      {step === "read" && <Read {...p} ctx={ctx} />}
      {step === "translate" && <Translate {...p} ctx={ctx} />}
      {step === "vocab" && <Vocab {...p} ctx={ctx} />}
    </>
  );
}

type StepProps = Props & { ctx: { enrollmentId: string; day: number } };

/* ---------- 1. 듣기 ---------- */
function Listen({ passage, vocab, rec, ctx, readOnly, onDone }: StepProps & { onDone: () => void }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const [, start] = useTransition();
  const finish = () => {
    if (readOnly) return;
    start(async () => {
      await markListened(ctx);
      setMsg("끝까지 들었어요! 이제 소리 내어 읽어 볼까요?");
      router.refresh();
    });
  };
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>1. 듣기</h2>
      <p className="muted small">지문 음성을 처음부터 끝까지 들으며 눈으로 따라 읽어요. 건너뛰기는 할 수 없어요.{rec.listen && " (이미 완료했어요. 다시 들어도 돼요.)"}</p>
      {passage.audioUrl && !audioFailed
        ? <AudioPlayer src={passage.audioUrl} onEnded={finish} onError={() => setAudioFailed(true)} />
        : <SpeechPlayer text={passage.body} onEnded={finish} />}
      {msg && (
        <div className="msg ok">
          {msg} <button className="btn small" onClick={onDone}>다음 단계로</button>
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <BoldPassage body={passage.body} vocab={vocab} showMeaning />
      </div>
    </div>
  );
}

function AudioPlayer({ src, onEnded, onError }: { src: string; onEnded: () => void; onError?: () => void }) {
  const a = useRef<HTMLAudioElement>(null);
  const max = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  return (
    <div className="row">
      <audio
        ref={a} src={src} preload="metadata"
        onError={() => onError?.()}
        onLoadedMetadata={(e) => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          if (t > max.current + 1.5) e.currentTarget.currentTime = max.current; // 앞으로 건너뛰기 막기
          else max.current = Math.max(max.current, t);
          setPos(e.currentTarget.currentTime);
        }}
        onEnded={(e) => {
          setPlaying(false);
          const d = e.currentTarget.duration;
          // 끝까지 순서대로 들었을 때만 인정 (길이를 모르는 파일은 끝에 도달한 것으로 인정)
          if (!Number.isFinite(d) || max.current >= d - 2) onEnded();
          max.current = 0;
        }}
      />
      <button className="btn" onClick={() => { if (!a.current) return; if (playing) a.current.pause(); else a.current.play(); setPlaying(!playing); }}>
        {playing ? "일시 정지" : pos > 0 ? "이어 듣기" : "▶ 듣기"}
      </button>
      <div className="spacer bar" style={{ minWidth: 160 }}><span style={{ width: dur ? `${(pos / dur) * 100}%` : 0 }} /></div>
      <span className="small muted">{Math.floor(pos)}s / {Math.floor(dur)}s</span>
    </div>
  );
}

/** 음성 파일이 아직 없을 때: 브라우저의 영어 음성으로 읽어 준다 */
function SpeechPlayer({ text, onEnded }: { text: string; onEnded: () => void }) {
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [idx, setIdx] = useState(0);
  const [rate, setRate] = useState(0.9);
  const sentences = useRef<string[]>(text.match(/[^.!?]+[.!?]+["”]?\s*/g) ?? [text]);
  const cancelled = useRef(false);
  // 크롬(특히 안드로이드)은 참조가 없는 utterance를 지워 버려 onend가 안 오는 문제가 있어 붙잡아 둔다
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  function speakFrom(i: number) {
    const synth = window.speechSynthesis;
    if (i >= sentences.current.length) { setState("idle"); setIdx(0); onEnded(); return; }
    const u = new SpeechSynthesisUtterance(sentences.current[i]);
    u.lang = "en-US"; u.rate = rate;
    const voice = synth.getVoices().find((v) => v.lang.startsWith("en-US")) ?? synth.getVoices().find((v) => v.lang.startsWith("en"));
    if (voice) u.voice = voice;
    current.current = u;
    u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") setState("idle"); };
    u.onend = () => { if (!cancelled.current) { setIdx(i + 1); speakFrom(i + 1); } };
    synth.speak(u);
  }
  useEffect(() => () => { cancelled.current = true; if (supported) window.speechSynthesis.cancel(); }, [supported]);

  if (!supported) return <div className="msg warn">이 브라우저는 음성 읽기를 지원하지 않아요. 크롬이나 사파리로 열어 주세요.</div>;
  return (
    <div className="row">
      {state !== "playing" ? (
        <button className="btn" onClick={() => {
          cancelled.current = false;
          if (state === "paused") { window.speechSynthesis.resume(); setState("playing"); return; }
          window.speechSynthesis.cancel();
          setState("playing"); speakFrom(idx);
        }}>{state === "paused" ? "이어 듣기" : "▶ 듣기"}</button>
      ) : (
        <button className="btn" onClick={() => { window.speechSynthesis.pause(); setState("paused"); }}>일시 정지</button>
      )}
      <div className="spacer bar" style={{ minWidth: 160 }}><span style={{ width: `${(idx / sentences.current.length) * 100}%` }} /></div>
      <label className="small" style={{ margin: 0, fontWeight: 400 }}>
        속도{" "}
        <select value={rate} onChange={(e) => setRate(Number(e.target.value))} disabled={state === "playing"} style={{ width: "auto", padding: "4px 8px" }}>
          <option value={0.8}>느리게</option><option value={0.9}>보통</option><option value={1}>빠르게</option>
        </select>
      </label>
      <span className="small muted">{idx}/{sentences.current.length} 문장</span>
    </div>
  );
}

/* ---------- 2. 소리 내어 읽기 ---------- */
function Read({ passage, vocab, rec, ctx, readOnly }: StepProps) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "recording" | "recorded" | "uploading">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const blob = useRef<Blob | null>(null);
  const mr = useRef<MediaRecorder | null>(null);
  const t0 = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function startRec() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
      const m = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const chunks: Blob[] = [];
      m.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      m.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        blob.current = new Blob(chunks, { type: m.mimeType || "audio/webm" });
        setUrl(URL.createObjectURL(blob.current));
        setStatus("recorded");
      };
      m.start();
      mr.current = m;
      t0.current = Date.now();
      setSecs(0);
      timer.current = setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 500);
      setStatus("recording");
    } catch {
      setErr("마이크를 사용할 수 없어요. 브라우저에서 마이크 사용을 허용해 주세요.");
    }
  }
  function stopRec() {
    if (timer.current) clearInterval(timer.current);
    setSecs(Math.round((Date.now() - t0.current) / 1000));
    mr.current?.stop();
  }
  async function submit() {
    if (!blob.current) return;
    setStatus("uploading");
    setErr(null);
    const fd = new FormData();
    fd.set("enrollmentId", ctx.enrollmentId);
    fd.set("day", String(ctx.day));
    fd.set("secs", String(secs));
    fd.set("file", blob.current, "reading");
    const res = await fetch("/api/recording", { method: "POST", body: fd });
    if (!res.ok) {
      setErr((await res.json().catch(() => ({}))).error ?? "녹음을 올리지 못했어요. 다시 시도해 주세요.");
      setStatus("recorded");
      return;
    }
    const r2 = await completeRead(ctx);
    if ("error" in r2 && r2.error) { setErr(r2.error); setStatus("recorded"); return; }
    router.refresh();
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>2. 소리 내어 읽기</h2>
      <p className="muted small">지문 전체를 내 목소리로 소리 내어 읽고 녹음해요. 녹음한 뒤 들어 보고 다시 녹음할 수 있어요.</p>
      {rec.read && rec.recordingUrl && (
        <div className="msg ok">제출한 녹음 <audio controls src={rec.recordingUrl} style={{ verticalAlign: "middle", maxWidth: "100%" }} /></div>
      )}
      {!readOnly && !rec.read && (
        <div className="row">
          {status !== "recording" ? (
            <button className="btn" onClick={startRec} disabled={status === "uploading"}>● {url ? "다시 녹음" : "녹음 시작"}</button>
          ) : (
            <button className="btn danger" onClick={stopRec}>■ 녹음 끝내기 ({secs}초)</button>
          )}
          {url && status !== "recording" && <audio controls src={url} style={{ maxWidth: "100%" }} />}
          {url && status !== "recording" && (
            <button className="btn" onClick={submit} disabled={status === "uploading"}>{status === "uploading" ? "올리는 중…" : "이 녹음 제출"}</button>
          )}
        </div>
      )}
      {err && <div className="msg error">{err}</div>}
      <div style={{ marginTop: 16 }}>
        <BoldPassage body={passage.body} vocab={vocab} showMeaning />
      </div>
    </div>
  );
}

/* ---------- 3. 해석 ---------- */
function Translate({ passage, vocab, rec, ctx, readOnly }: StepProps) {
  const router = useRouter();
  const key = `drc-draft-${ctx.enrollmentId}-${ctx.day}`;
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const stats = useRef<TypingStats>({
    inputEvents: 0, insertedChars: 0, deletedChars: 0, bigInserts: 0, pauses: 0, pasteAttempts: 0,
    blurCount: 0, hiddenSecs: 0, burstAfterBlur: 0, intervalCv: null,
  });
  const last = useRef<number | null>(null);
  const intervals = useRef<number[]>([]);
  const prevLen = useRef(0);
  const hiddenAt = useRef<number | null>(null);
  const returnedAt = useRef<number | null>(null);
  const sinceReturn = useRef(0);

  useEffect(() => {
    if (rec.translation) return;
    try {
      const d = localStorage.getItem(key);
      if (d) { setText(d); prevLen.current = d.length; }
    } catch {}
    startTranslation(ctx);
    const onHide = () => {
      if (document.hidden) { hiddenAt.current = Date.now(); stats.current.blurCount++; }
      else if (hiddenAt.current) {
        stats.current.hiddenSecs += Math.round((Date.now() - hiddenAt.current) / 1000);
        hiddenAt.current = null; returnedAt.current = Date.now(); sinceReturn.current = 0;
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onChange(v: string) {
    const now = Date.now();
    const s = stats.current;
    const diff = v.length - prevLen.current;
    s.inputEvents++;
    if (diff > 0) s.insertedChars += diff; else s.deletedChars += -diff;
    if (diff >= 15) s.bigInserts++;
    if (last.current) {
      const gap = now - last.current;
      if (gap > 5000) s.pauses++;
      else if (gap > 30 && intervals.current.length < 2000) intervals.current.push(gap);
    }
    if (returnedAt.current && now - returnedAt.current < 10000 && diff > 0) {
      sinceReturn.current += diff;
      if (sinceReturn.current >= 40) { s.burstAfterBlur++; returnedAt.current = null; }
    }
    last.current = now;
    prevLen.current = v.length;
    setText(v);
    try { localStorage.setItem(key, v); } catch {}
  }

  function submit() {
    const iv = intervals.current;
    if (iv.length > 20) {
      const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
      const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
      stats.current.intervalCv = Math.round((sd / mean) * 100) / 100;
    }
    setErr(null);
    start(async () => {
      const res = await submitTranslation(ctx, text, stats.current);
      if ("error" in res && res.error) { setErr(res.error); return; }
      try { localStorage.removeItem(key); } catch {}
      router.refresh();
    });
  }

  if (rec.translation) {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>3. 해석 (제출 완료)</h2>
        <BoldPassage body={passage.body} vocab={vocab} showMeaning />
        <h3>내 해석</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{rec.translation}</p>
        <h3>오늘의 고급 어휘</h3>
        <VocabList vocab={vocab} />
      </div>
    );
  }
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>3. 해석</h2>
      <p className="muted small">번역기나 AI 없이 내가 이해한 대로 직접 타이핑해요. 붙여넣기는 할 수 없어요. 시간 제한은 없어요. 쓰는 중에 나갔다 와도 내용은 남아 있어요.</p>
      <BoldPassage body={passage.body} vocab={vocab} showMeaning={false} />
      <label htmlFor="tr">나의 해석</label>
      <textarea
        id="tr" value={text} disabled={readOnly || pending} autoComplete="off" autoCorrect="off" spellCheck={false} translate="no"
        onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => { e.preventDefault(); stats.current.pasteAttempts++; setErr("붙여넣기는 할 수 없어요. 직접 입력해 주세요."); }}
        onDrop={(e) => { e.preventDefault(); stats.current.pasteAttempts++; }}
        style={{ minHeight: 240 }}
      />
      <div className="row" style={{ marginTop: 8 }}>
        <span className="small muted">{text.trim().length}자</span>
        <span className="spacer" />
        <button className="btn" onClick={submit} disabled={readOnly || pending || text.trim().length < 30}>{pending ? "제출 중…" : "해석 제출"}</button>
      </div>
      {err && <div className="msg error">{err}</div>}
    </div>
  );
}

function VocabList({ vocab }: { vocab: V[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>단어</th><th>품사</th><th>뜻</th></tr></thead>
        <tbody>
          {vocab.map((v) => (
            <tr key={v.id}><td className="vw">{v.word}</td><td>{v.pos}</td><td>{v.meaning}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 4. 단어 테스트 ---------- */
function Vocab({ vocab, rec, ctx, readOnly }: StepProps) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [sp, setSp] = useState<Record<string, string>>({});
  const [ex, setEx] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // 지문 순서와 다르게 섞어서 낸다 (id 순서 = 무작위에 가까움)
  const order = useRef([...vocab].sort((a, b) => a.id.localeCompare(b.id)));

  if (rec.vocabAnswers) {
    const byId = new Map(vocab.map((v) => [v.id, v]));
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>4. 단어 테스트 결과 · 철자 {rec.vocabScore}/10</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>뜻</th><th>내 답</th><th>정답</th></tr></thead>
            <tbody>
              {rec.vocabAnswers.spelling.map((a) => {
                const v = byId.get(a.vocabId);
                return (
                  <tr key={a.vocabId}>
                    <td>{v?.meaning}</td>
                    <td>{a.answer || "-"} {a.correct ? <span className="badge ok">정답</span> : <span className="badge bad">오답</span>}</td>
                    <td className="vw">{v?.word}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h3>예문 해석</h3>
        {rec.vocabAnswers.examples.map((a) => {
          const v = byId.get(a.vocabId);
          return (
            <div key={a.vocabId} style={{ borderBottom: "1px solid var(--line)", padding: "8px 0" }}>
              <p lang="en">{v?.example}</p>
              <p className="small">내 해석: {a.answer}</p>
              <p className="small muted">예시 해석: {v?.exampleKo}</p>
            </div>
          );
        })}
        <p className="small muted">예문 해석은 선생님이 확인하고 피드백을 드려요. 틀린 단어는 내 기록의 오답 단어장에 모여요.</p>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>4. 단어 테스트 (도전)</h2>
        <p>오늘의 고급 어휘 10개를 다시 한 번 보고, 준비되면 테스트를 시작하세요. 테스트 중에는 단어 목록이 보이지 않아요.</p>
        <VocabList vocab={vocab} />
        <button className="btn" style={{ marginTop: 12 }} onClick={() => setStarted(true)} disabled={readOnly}>테스트 시작</button>
      </div>
    );
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>4. 단어 테스트</h2>
      <h3>① 철자 쓰기: 뜻을 보고 영어 단어를 쓰세요 (기본형)</h3>
      {order.current.map((v, i) => (
        <div key={v.id} className="row" style={{ marginBottom: 8 }}>
          <span style={{ minWidth: 24 }}>{i + 1}.</span>
          <span style={{ flex: "1 1 220px" }}>{v.meaning} <span className="muted small">({v.pos})</span></span>
          <input
            type="text" style={{ flex: "1 1 200px" }} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            value={sp[v.id] ?? ""} onChange={(e) => setSp({ ...sp, [v.id]: e.target.value })} onPaste={(e) => e.preventDefault()}
          />
        </div>
      ))}
      <h3>② 예문 해석: 굵은 단어에 유의하여 해석하세요</h3>
      {vocab.map((v, i) => (
        <div key={v.id} style={{ marginBottom: 12 }}>
          <p lang="en" style={{ margin: "4px 0" }}>{i + 1}. <Highlight text={v.example} v={v} /></p>
          <input type="text" autoComplete="off" value={ex[v.id] ?? ""} onChange={(e) => setEx({ ...ex, [v.id]: e.target.value })} onPaste={(e) => e.preventDefault()} />
        </div>
      ))}
      {err && <div className="msg error">{err}</div>}
      <button className="btn" disabled={pending} onClick={() => {
        setErr(null);
        start(async () => {
          const res = await submitVocab(ctx, sp, ex);
          if ("error" in res && res.error) { setErr(res.error); return; }
          router.refresh();
        });
      }}>{pending ? "제출 중…" : "단어 테스트 제출"}</button>
    </div>
  );
}

function Highlight({ text, v }: { text: string; v: V }) {
  const stem = v.word.split(" ")[0].toLowerCase().slice(0, Math.max(4, v.word.split(" ")[0].length - 2));
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((w, i) =>
        w.toLowerCase().replace(/[^a-z\-']/g, "").startsWith(stem) ? <b key={i} className="vw">{w}</b> : <span key={i}>{w}</span>,
      )}
    </>
  );
}
