import { sql } from "@/lib/db";
import StudentSignupForm from "./StudentSignupForm";

export const dynamic = "force-dynamic";

export default async function StudentSignup() {
  const schools = await sql<{ id: string; name: string; city: string }[]>`
    select id, name, city from schools where active order by name`;
  const cohorts = await sql<{ id: string; school_id: string; title: string }[]>`
    select id, school_id, title from cohorts where signup_open order by created_at desc`;
  return (
    <main className="container narrow">
      <h1>학생 가입 신청</h1>
      <p className="muted">신청하면 우리 학교 선생님이 확인한 뒤 승인해요.</p>
      <StudentSignupForm schools={schools} cohorts={cohorts} />
    </main>
  );
}
