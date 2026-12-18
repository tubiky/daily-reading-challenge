import { sql } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { toggleSchool } from "@/app/actions/admin";
import SchoolTools from "./SchoolTools";

export const dynamic = "force-dynamic";

export default async function Schools() {
  await requireSuper();
  const rows = await sql<{ id: string; name: string; city: string; active: boolean; neis_code: string | null; teachers: number; students: number }[]>`
    select s.id, s.name, s.city, s.active, s.neis_code,
      (select count(*)::int from teachers t where t.school_id = s.id and t.status = 'approved') as teachers,
      (select count(*)::int from students st where st.school_id = s.id) as students
    from schools s order by s.city, s.name`;
  return (
    <main className="container">
      <h1>학교 목록</h1>
      <p className="muted">가입할 때 고를 수 있는 학교 목록이에요. 충북 고등학교만 넣어 두세요. 사용을 끄면 목록에서 사라져요.</p>
      <SchoolTools hasKey={!!process.env.NEIS_API_KEY} />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>시·군</th><th>학교</th><th>교사</th><th>학생</th><th>사용</th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.city}</td><td>{s.name}</td><td>{s.teachers}</td><td>{s.students}</td>
                <td>
                  <form action={toggleSchool}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className={"btn small" + (s.active ? " secondary" : "")}>{s.active ? "사용 중 · 끄기" : "꺼짐 · 켜기"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">모두 {rows.length}곳</p>
      </div>
    </main>
  );
}
