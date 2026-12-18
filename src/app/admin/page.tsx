import Link from "next/link";
import { sql } from "@/lib/db";
import { teacherCohorts } from "@/lib/admin";
import { getPassage, type DailyRecord } from "@/lib/data";
import { fmtDate, kstToday } from "@/lib/time";
import { readingSecs } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c: cid } = await searchParams;
  const { t, cohorts } = await teacherCohorts();
  const today = kstToday();
  const [pending] = await sql`
    select count(*)::int as n from enrollments e join cohorts c on c.id = e.cohort_id
    where e.status = 'pending' and (${t.role === "super"} or c.school_id = ${t.school_id})`;
  const [pendingT] = t.role === "super" ? await sql`select count(*)::int as n from teachers where status = 'pending'` : [{ n: 0 }];

  if (!cohorts.length) {
    return (
      <main className="container">
        <h1>관리자 화면</h1>
        <div className="msg info">아직 회차가 없어요. <Link href="/admin/cohorts/new">새 회차 만들기</Link></div>
        {pendingT.n > 0 && <div className="msg warn">승인을 기다리는 교사가 {pendingT.n}명 있어요. <Link href="/admin/approvals">가입 승인</Link></div>}
      </main>
    );
  }
  const c =
    cohorts.find((x) => x.id === cid) ??
    cohorts.find((x) => x.dates[0] <= today && today <= x.dates[x.dates.length - 1]) ??
    cohorts[0];
  const idx = c.dates.indexOf(today);
  const day = idx >= 0 ? idx + 1 : null;
  const passage = day ? await getPassage(c.set_id, day) : null;
  const members = await sql<{ id: string; nickname: string; name: string; student_no: string }[]>`
    select e.id, e.nickname, s.name, s.student_no from enrollments e join students s on s.id = e.student_id
    where e.cohort_id = ${c.id} and e.status = 'approved' order by s.student_no`;
  const recs = day
    ? await sql<DailyRecord[]>`select d.* from daily_records d join enrollments e on e.id = d.enrollment_id where e.cohort_id = ${c.id} and d.day = ${day}`
    : [];
  const by = new Map(recs.map((r) => [r.enrollment_id, r]));
  const est = passage ? readingSecs(passage.word_count) : 60;
  const doneN = recs.filter((r) => r.completed_at).length;

  return (
    <main className="container">
      <div className="row">
        <h1 style={{ margin: 0 }}>오늘 현황</h1>
        <span className="spacer" />
        <form className="row">
          <select name="c" defaultValue={c.id} style={{ width: "auto" }}>
            {cohorts.map((x) => <option key={x.id} value={x.id}>{t.role === "super" ? `${x.school_name} · ` : ""}{x.title}</option>)}
          </select>
          <button className="btn small secondary">보기</button>
        </form>
      </div>
      {(pending.n > 0 || pendingT.n > 0) && (
        <div className="msg warn">
          승인 대기: 학생 {pending.n}명{t.role === "super" ? `, 교사 ${pendingT.n}명` : ""} · <Link href="/admin/approvals">가입 승인으로 가기</Link>
        </div>
      )}
      <p className="muted">{c.set_label} · {fmtDate(today)} {day ? `· ${day}일차 「${passage?.title}」` : "· 오늘은 지문이 없는 날이에요"}</p>
      {day && (
        <>
          <div className="grid2">
            <div className="card" style={{ margin: 0 }}><p className="small muted" style={{ margin: 0 }}>참여 학생</p><div className="kpi">{members.length}명</div></div>
            <div className="card" style={{ margin: 0 }}><p className="small muted" style={{ margin: 0 }}>오늘 완료</p><div className="kpi">{doneN}명</div></div>
          </div>
          <div className="card table-wrap">
            <table>
              <thead>
                <tr><th>학번</th><th>이름 (별명)</th><th className="center">듣기</th><th className="center">읽기</th><th className="center">해석</th><th className="center">단어</th><th>확인 필요</th></tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const r = by.get(m.id);
                  const s = r?.suspicion as { level?: string; reasons?: string[] } | null;
                  const flags: string[] = [];
                  if (s?.level && s.level !== "none") flags.push(...(s.reasons ?? []));
                  if (r?.recording_secs != null && Number(r.recording_secs) < est * 0.5) flags.push(`짧은 녹음 ${Math.round(Number(r.recording_secs))}초`);
                  const ck = (v: unknown) => (v ? <span className="badge ok">✓</span> : <span className="muted">-</span>);
                  return (
                    <tr key={m.id}>
                      <td>{m.student_no}</td>
                      <td><Link href={`/admin/cohorts/${c.id}/students/${m.id}?day=${day}`}>{m.name}</Link> <span className="muted small">({m.nickname})</span></td>
                      <td className="center">{ck(r?.listen_done_at)}{r?.listen_plays ? <span className="small muted"> {r.listen_plays}회</span> : null}</td>
                      <td className="center">{ck(r?.read_done_at)}</td>
                      <td className="center">{ck(r?.translation_submitted_at)}</td>
                      <td className="center">{r?.vocab_score != null ? `${r.vocab_score}/10` : "-"}</td>
                      <td>{flags.length ? <span className="flag small">⚑ {flags.join(", ")}</span> : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted">⚑ 확인 필요 표시는 선생님 화면에만 보여요. 학생 이름을 누르면 녹음·해석·입력 기록을 볼 수 있어요.</p>
        </>
      )}
      <Link className="btn secondary" href={`/admin/cohorts/${c.id}`}>전체 현황표 보기</Link>
    </main>
  );
}
