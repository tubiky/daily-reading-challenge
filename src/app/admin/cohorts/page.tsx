import Link from "next/link";
import { sql } from "@/lib/db";
import { teacherCohorts } from "@/lib/admin";
import { fmtDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Cohorts() {
  const { t, cohorts } = await teacherCohorts();
  const counts = await sql<{ cohort_id: string; approved: number; pending: number }[]>`
    select cohort_id, count(*) filter (where status='approved')::int as approved, count(*) filter (where status='pending')::int as pending
    from enrollments group by cohort_id`;
  const by = new Map(counts.map((c) => [c.cohort_id, c]));
  return (
    <main className="container">
      <div className="row">
        <h1 style={{ margin: 0 }}>회차 관리</h1>
        <span className="spacer" />
        <Link className="btn" href="/admin/cohorts/new">새 회차 만들기</Link>
      </div>
      <div className="card table-wrap">
        {cohorts.length === 0 ? <p className="muted">아직 회차가 없어요.</p> : (
          <table>
            <thead><tr>{t.role === "super" && <th>학교</th>}<th>회차</th><th>지문 세트</th><th>기간</th><th>참여 신청</th><th>학생</th></tr></thead>
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.id}>
                  {t.role === "super" && <td>{c.school_name}</td>}
                  <td><Link href={`/admin/cohorts/${c.id}`}>{c.title}</Link></td>
                  <td>{c.set_label}</td>
                  <td className="small">{fmtDate(c.dates[0])} ~ {fmtDate(c.dates[c.dates.length - 1])}</td>
                  <td>{c.signup_open ? <span className="badge ok">받는 중</span> : <span className="badge miss">마감</span>}</td>
                  <td>{by.get(c.id)?.approved ?? 0}명{by.get(c.id)?.pending ? <span className="badge late"> 대기 {by.get(c.id)?.pending}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
