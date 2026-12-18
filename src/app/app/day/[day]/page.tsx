import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveEnrollment } from "@/lib/student";
import { getPassage, getRecord, getVocab, stateOfDay } from "@/lib/data";
import { fmtDate } from "@/lib/time";
import DayFlow from "./DayFlow";
import { studentFeedback } from "@/lib/studentFeedback";
import StudentFeedback from "@/components/feedback/StudentFeedback";

export const dynamic = "force-dynamic";

export default async function DayPage({ params }: { params: Promise<{ day: string }> }) {
  const { day: dayStr } = await params;
  const day = Number(dayStr);
  const { e } = await requireActiveEnrollment();
  if (!Number.isInteger(day) || day < 1 || day > e.dates.length) notFound();
  const state = stateOfDay(e, day);
  const passage = await getPassage(e.set_id, day);
  if (!passage) notFound();

  if (state === "locked") {
    return (
      <main className="container narrow">
        <div className="msg info">{day}일차 지문은 {fmtDate(e.dates[day - 1])}에 열려요.</div>
        <Link href="/app">돌아가기</Link>
      </main>
    );
  }

  const rec = await getRecord(e.id, day);
  if (state === "closed" && !rec?.completed_at) {
    return (
      <main className="container narrow">
        <div className="msg warn">{day}일차 지문은 마감되었어요.</div>
        <Link href="/app">돌아가기</Link>
      </main>
    );
  }

  const [vocab, fb] = await Promise.all([getVocab(passage.id), studentFeedback(e.id, e.set_id, day)]);
  const vocabDone = !!rec?.vocab_done_at;
  return (
    <main className="container">
      <p className="small muted">
        <Link href="/app">오늘의 과제</Link> › {day}일차 · {fmtDate(e.dates[day - 1])} {state === "late" && <span className="badge late">지각 제출 기간</span>}
      </p>
      <h1>{passage.title}</h1>
      <p className="muted small">{passage.field} · {passage.word_count} words</p>
      {fb.length > 0 && (
        <section aria-label="선생님 피드백">
          <h2 className="small" style={{ margin: "8px 0" }}>💬 이 지문에 대한 선생님 피드백</h2>
          <StudentFeedback items={fb} showHeading={false} />
        </section>
      )}
      <DayFlow
        enrollmentId={e.id}
        day={day}
        readOnly={state === "closed"}
        passage={{ body: passage.body, audioUrl: audioUrlFor(passage) }}
        vocab={vocab.map((v) => ({
          id: v.id, word: v.word, pos: v.pos, meaning: v.meaning, forms: v.forms, example: v.example,
          exampleKo: vocabDone ? v.example_ko : null,
        }))}
        rec={{
          listen: !!rec?.listen_done_at,
          read: !!rec?.read_done_at,
          hasRecording: !!rec?.recording_path,
          recordingUrl: rec?.recording_path ? `/api/file?p=${encodeURIComponent(rec.recording_path)}` : null,
          translationStarted: !!rec?.translation_started_at,
          translation: rec?.translation_submitted_at ? rec.translation : null,
          vocabAnswers: rec?.vocab_answers ?? null,
          vocabScore: rec?.vocab_score ?? null,
          completed: !!rec?.completed_at,
          late: !!rec?.late,
        }}
      />
    </main>
  );
}

// 교사가 따로 올린 음성(audio_path)이 있으면 그것을, 없으면 사이트에 들어 있는 AI 음성 파일을 쓴다.
function audioUrlFor(p: { set_id: string; day: number; audio_path: string | null }) {
  if (p.audio_path) return p.audio_path.startsWith("/") ? p.audio_path : `/api/file?p=${encodeURIComponent(p.audio_path)}`;
  return `/audio/${p.set_id}/${String(p.day).padStart(2, "0")}.mp3`;
}
