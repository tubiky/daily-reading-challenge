import { sql } from "@/lib/db";
import { requireTeacher } from "@/lib/auth";
import { approveEnrollments, approveTeachers } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

export default async function Approvals() {
  const t = await requireTeacher();
  const students = await sql<{ id: string; student_no: string; name: string; nickname: string; title: string; school: string; created_at: Date }[]>`
    select e.id, s.student_no, s.name, e.nickname, c.title, sc.name as school, e.created_at
    from enrollments e join students s on s.id = e.student_id join cohorts c on c.id = e.cohort_id join schools sc on sc.id = c.school_id
    where e.status = 'pending' and (${t.role === "super"} or c.school_id = ${t.school_id})
    order by c.title, s.student_no`;
  const teachers = t.role === "super"
    ? await sql<{ id: string; name: string; email: string; school: string; city: string; created_at: Date }[]>`
        select t.id, t.name, t.email, sc.name as school, sc.city, t.created_at from teachers t left join schools sc on sc.id = t.school_id
        where t.status = 'pending' order by t.created_at`
    : [];

  return (
    <main className="container">
      <h1>가입 승인</h1>

      <h2>학생 참여 신청 ({students.length})</h2>
      {students.length === 0 ? <p className="muted">승인을 기다리는 학생이 없어요.</p> : (
        <form action={approveEnrollments} className="card table-wrap">
          <table>
            <thead><tr><th>선택</th><th>챌린지</th><th>학번</th><th>이름</th><th>별명</th><th>신청 시각</th></tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <td><input type="checkbox" name="ids" value={s.id} defaultChecked aria-label={`${s.name} 선택`} /></td>
                  <td>{t.role === "super" ? `${s.school} · ` : ""}{s.title}</td><td>{s.student_no}</td><td>{s.name}</td><td>{s.nickname}</td>
                  <td className="small">{new Date(s.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">명단과 대조해 맞는 학생만 체크된 채로 두세요.</p>
          <div className="row">
            <button className="btn" name="decision" value="approve">선택한 학생 승인</button>
            <button className="btn secondary" name="decision" value="reject">선택한 학생 거절</button>
          </div>
        </form>
      )}

      {t.role === "super" && (
        <>
          <h2>교사 가입 신청 ({teachers.length})</h2>
          {teachers.length === 0 ? <p className="muted">승인을 기다리는 교사가 없어요.</p> : (
            <form action={approveTeachers} className="card table-wrap">
              <table>
                <thead><tr><th></th><th>학교</th><th>이름</th><th>이메일</th><th>신청 시각</th></tr></thead>
                <tbody>
                  {teachers.map((x) => (
                    <tr key={x.id}>
                      <td><input type="checkbox" name="ids" value={x.id} aria-label={`${x.name} 선택`} /></td>
                      <td>{x.city} · {x.school}</td><td>{x.name}</td><td>{x.email}</td>
                      <td className="small">{new Date(x.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="small muted">그 학교 선생님이 맞는지 확인한 뒤 체크해 승인하세요.</p>
              <div className="row">
                <button className="btn" name="decision" value="approve">선택한 교사 승인</button>
                <button className="btn secondary" name="decision" value="reject">선택한 교사 거절</button>
              </div>
            </form>
          )}
        </>
      )}
    </main>
  );
}
