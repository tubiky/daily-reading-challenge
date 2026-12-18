import Link from "next/link";
import { sql } from "@/lib/db";
import { currentEnrollment } from "@/lib/student";
import { streak, type DailyRecord } from "@/lib/data";
import { kstToday } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { active } = await currentEnrollment();
  if (!active) {
    return <main className="container narrow"><div className="msg info">승인된 챌린지가 생기면 대시보드를 볼 수 있어요. <Link href="/app">돌아가기</Link></div></main>;
  }
  const members = await sql<{ id: string; nickname: string }[]>`
    select id, nickname from enrollments where cohort_id = ${active.cohort_id} and status = 'approved'`;
  const recs = await sql<DailyRecord[]>`
    select d.* from daily_records d join enrollments e on e.id = d.enrollment_id
    where e.cohort_id = ${active.cohort_id} and e.status = 'approved'`;
  const today = kstToday();
  const todayDay = active.dates.indexOf(today) + 1;
  const passed = active.dates.filter((d) => d <= today).length;
  const rows = members
    .map((m) => {
      const r = recs.filter((x) => x.enrollment_id === m.id);
      return {
        id: m.id,
        nickname: m.nickname,
        done: r.filter((x) => x.completed_at).length,
        deep: r.filter((x) => x.completed_at && x.vocab_done_at).length,
        streak: streak(active.dates, r, today),
        today: todayDay > 0 && !!r.find((x) => x.day === todayDay && x.completed_at),
        me: m.id === active.id,
      };
    })
    .sort((a, b) => b.done - a.done || b.streak - a.streak || b.deep - a.deep);
  const todayCount = rows.filter((r) => r.today).length;

  return (
    <main className="container">
      <h1>참여 대시보드</h1>
      <p className="muted">{active.title} · 함께하는 친구 {rows.length}명 · 지금까지 {passed}일 진행</p>
      {todayDay > 0 && (
        <div className="card">
          <p className="small muted" style={{ margin: 0 }}>오늘 완료한 친구</p>
          <div className="kpi">{todayCount} / {rows.length}</div>
          <div className="bar"><span style={{ width: rows.length ? `${(todayCount / rows.length) * 100}%` : 0 }} /></div>
        </div>
      )}
      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>별명</th><th className="center">연속 참여</th><th className="center">완료한 날</th><th className="center">심화 완료</th><th className="center">오늘</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={r.me ? { background: "var(--brand-soft)" } : undefined}>
                <td><b>{r.nickname}</b> {r.me && <span className="badge info">나</span>}</td>
                <td className="center">{r.streak > 0 ? `🔥 ${r.streak}일` : "-"}</td>
                <td className="center">{r.done}일</td>
                <td className="center">{r.deep}일</td>
                <td className="center">{todayDay > 0 ? (r.today ? <span className="badge ok">완료</span> : <span className="badge miss">아직</span>) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">별명만 보여요. 해석 시간이나 단어 점수는 다른 친구에게 보이지 않아요.</p>
    </main>
  );
}
