import Link from "next/link";
import { sql } from "@/lib/db";
import { requireCohortAccess } from "@/lib/admin";
import { stateOfDay, type DailyRecord } from "@/lib/data";
import { cellFor, readingSecs } from "@/lib/status";
import RecordingArchive from "./RecordingArchive";
import { fmtDate } from "@/lib/time";
import { toggleSignup } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

export default async function CohortGrid({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { c } = await requireCohortAccess(id);
  const members = await sql<{ id: string; nickname: string; name: string; student_no: string }[]>`
    select e.id, e.nickname, s.name, s.student_no from enrollments e join students s on s.id = e.student_id
    where e.cohort_id = ${c.id} and e.status = 'approved' order by s.student_no`;
  const recs = await sql<DailyRecord[]>`select d.* from daily_records d join enrollments e on e.id = d.enrollment_id where e.cohort_id = ${c.id}`;
  const wc = await sql<{ day: number; word_count: number }[]>`select day, word_count from passages where set_id = ${c.set_id}`;
  const est = new Map(wc.map((w) => [w.day, readingSecs(w.word_count)]));
  const key = (e: string, d: number) => `${e}:${d}`;
  const by = new Map(recs.map((r) => [key(r.enrollment_id, r.day), r]));
  const days = c.dates.map((_, i) => i + 1);
  const fbs = await sql<{ enrollment_id: string; day: number | null; status: string; read_at: Date | null }[]>`
    select f.enrollment_id, f.day, f.status, f.read_at from feedback f join enrollments e on e.id = f.enrollment_id where e.cohort_id = ${c.id}`;
  const fb = new Map(fbs.map((f) => [key(f.enrollment_id, f.day ?? 0), f]));
  const [arch] = await sql<{ n: number; downloaded: Date | null; deleted: Date | null }[]>`
    select (select count(*)::int from daily_records d join enrollments e on e.id = d.enrollment_id
            where e.cohort_id = ${c.id} and d.recording_path is not null) as n,
           recordings_downloaded_at as downloaded, recordings_deleted_at as deleted
    from cohorts where id = ${c.id}`;
  const fbCls = (f?: { status: string; read_at: Date | null }) => (!f ? "" : f.status === "draft" ? "draft" : f.read_at ? "read" : "sent");

  return (
    <main className="container" style={{ maxWidth: 1200 }}>
      <p className="small muted"><Link href="/admin/cohorts">회차 관리</Link> › {c.title}</p>
      <div className="row">
        <h1 style={{ margin: 0 }}>{c.title}</h1>
        <span className="spacer" />
        <Link className="btn small secondary" href={`/admin/cohorts/${c.id}/stats`}>독해 시간 분석·결과 엑셀</Link>
        <form action={toggleSignup}>
          <input type="hidden" name="id" value={c.id} />
          <button className="btn small secondary">{c.signup_open ? "참여 신청 마감하기" : "참여 신청 다시 받기"}</button>
        </form>
      </div>
      <p className="muted">{c.school_name} · {c.set_label} · {fmtDate(c.dates[0])} ~ {fmtDate(c.dates[c.dates.length - 1])} · 학생 {members.length}명</p>
      <p className="small">
        <span className="dot deep">심</span> 심화 완료 <span className="dot ok">완</span> 완료 <span className="dot late">지</span> 지각 완료{" "}
        <span className="dot prog">중</span> 진행 중 <span className="dot miss">미</span> 미완료 <span className="flag">⚑</span> 확인 필요(선생님만 보임){" "}
        · 피드백 <span className="fb-dot sent" /> 보냄(안 읽음) <span className="fb-dot read" /> 학생 읽음 <span className="fb-dot draft" /> 임시 저장
      </p>
      <div className="card table-wrap" style={{ padding: 8 }}>
        <table className="grid-status">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>학생</th>
              {days.map((d) => <th key={d} title={fmtDate(c.dates[d - 1])}>{d}</th>)}
              <th>완료</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const done = recs.filter((r) => r.enrollment_id === m.id && r.completed_at).length;
              return (
                <tr key={m.id}>
                  <td style={{ textAlign: "left", whiteSpace: "nowrap" }}>
                    <Link href={`/admin/cohorts/${c.id}/students/${m.id}`}>{m.student_no} {m.name}</Link>
                  </td>
                  {days.map((d) => {
                    const cell = cellFor(by.get(key(m.id, d)), stateOfDay(c, d), est.get(d) ?? 60);
                    return (
                      <td key={d} title={cell.flagWhy.join(", ")}>
                        <Link href={`/admin/cohorts/${c.id}/students/${m.id}?day=${d}`} style={{ textDecoration: "none" }}>
                          <span className={"dot " + cell.cls}>{cell.text}</span>
                        </Link>
                        {cell.flag && <span className="flag" style={{ fontSize: ".7rem" }}>⚑</span>}
                        {fb.get(key(m.id, d)) && <span className={"fb-dot " + fbCls(fb.get(key(m.id, d)))} title="피드백" />}
                      </td>
                    );
                  })}
                  <td><b>{done}</b>{fb.get(key(m.id, 0)) && <span className={"fb-dot " + fbCls(fb.get(key(m.id, 0)))} title="종합 피드백" />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {members.length === 0 && <p className="muted">승인된 학생이 아직 없어요. <Link href="/admin/approvals">가입 승인</Link></p>}
      <RecordingArchive cohortId={c.id} title={c.title} count={arch?.n ?? 0}
        downloadedAt={arch?.downloaded ? new Date(arch.downloaded).toISOString() : null}
        deletedAt={arch?.deleted ? new Date(arch.deleted).toISOString() : null} />
    </main>
  );
}
