import Link from "next/link";
import { sql } from "@/lib/db";
import { currentEnrollment } from "@/lib/student";
import { getRecords, stateOfDay } from "@/lib/data";
import { fmtDate, fmtSecs } from "@/lib/time";
import { feedbackFor } from "@/lib/feedback";

export const dynamic = "force-dynamic";

export default async function Records() {
  const { active } = await currentEnrollment();
  if (!active) return <main className="container narrow"><div className="msg info">아직 기록이 없어요. <Link href="/app">돌아가기</Link></div></main>;
  const recs = await getRecords(active.id);
  const byDay = new Map(recs.map((r) => [r.day, r]));
  const passages = await sql<{ day: number; title: string; word_count: number }[]>`
    select day, title, word_count from passages where set_id = ${active.set_id} order by day`;
  const wrong = await sql<{ word: string; meaning: string; day: number; answer: string }[]>`
    select v.word, v.meaning, p.day, a->>'answer' as answer
    from daily_records d
    cross join lateral jsonb_array_elements(d.vocab_answers->'spelling') a
    join vocab v on v.id = (a->>'vocabId')::uuid
    join passages p on p.id = v.passage_id
    where d.enrollment_id = ${active.id} and (a->>'correct')::boolean = false
    order by p.day, v.ord`;
  const fbs = await feedbackFor(active.id, { sentOnly: true });
  const fbDay = new Map(fbs.filter((f) => f.day !== null).map((f) => [f.day!, f]));
  const timed = recs.filter((r) => r.translation_secs);
  const maxSecs = Math.max(1, ...timed.map((r) => r.translation_secs ?? 0));

  return (
    <main className="container">
      <h1>내 기록</h1>
      <p className="muted">{active.title}</p>

      <h2>날짜별 기록</h2>
      <div className="card table-wrap">
        <table className="nowrap-sm">
          <thead><tr><th>일차</th><th>날짜</th><th>지문</th><th>상태</th><th>해석 시간</th><th>단어</th><th>피드백</th></tr></thead>
          <tbody>
            {active.dates.map((d, i) => {
              const day = i + 1;
              const r = byDay.get(day);
              const st = stateOfDay(active, day);
              const badge = r?.completed_at
                ? r.vocab_done_at ? <span className="badge deep">심화 완료</span> : r.late ? <span className="badge late">지각 완료</span> : <span className="badge ok">완료</span>
                : st === "closed" ? <span className="badge miss">미완료</span> : st === "locked" ? <span className="muted small">예정</span> : <span className="badge info">진행 중</span>;
              return (
                <tr key={day}>
                  <td>{day}</td>
                  <td>{fmtDate(d)}</td>
                  <td>{st === "locked" ? "-" : <Link href={`/app/day/${day}`}>{passages[i]?.title}</Link>}</td>
                  <td>{badge}</td>
                  <td>{fmtSecs(r?.translation_secs)}</td>
                  <td>{r?.vocab_score != null ? `${r.vocab_score}/10` : "-"}</td>
                  <td>{fbDay.get(day) ? <Link href={`/app/feedback#day-${day}`}>💬{!fbDay.get(day)!.read_at && <span className="badge new">새</span>}</Link> : "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>해석 시간 변화</h2>
      <div className="card">
        {timed.length === 0 ? <p className="muted">해석을 제출하면 여기에 기록돼요.</p> : timed.map((r) => (
          <div key={r.day} className="row" style={{ marginBottom: 6 }}>
            <span style={{ width: 56 }} className="small">{r.day}일차</span>
            <div className="bar spacer"><span style={{ width: `${((r.translation_secs ?? 0) / maxSecs) * 100}%` }} /></div>
            <span style={{ width: 120, textAlign: "right" }} className="small">
              {fmtSecs(r.translation_secs)} · 분당 {Math.round(((passages[r.day - 1]?.word_count ?? 0) / (r.translation_secs ?? 1)) * 60)}단어
            </span>
          </div>
        ))}
      </div>

      <h2>오답 단어장</h2>
      <div className="card table-wrap">
        {wrong.length === 0 ? <p className="muted">틀린 단어가 없어요. 멋져요!</p> : (
          <table>
            <thead><tr><th>단어</th><th>뜻</th><th>내 답</th><th>일차</th></tr></thead>
            <tbody>
              {wrong.map((w, i) => (
                <tr key={i}><td className="vw">{w.word}</td><td>{w.meaning}</td><td>{w.answer || "-"}</td><td>{w.day}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
