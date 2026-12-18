import { sql } from "@/lib/db";
import TeacherSignupForm from "./TeacherSignupForm";

export const dynamic = "force-dynamic";

export default async function TeacherSignup() {
  const schools = await sql<{ id: string; name: string; city: string }[]>`
    select id, name, city from schools where active order by name`;
  return (
    <main className="container narrow">
      <h1>교사 가입 신청</h1>
      <p className="muted">충북 고등학교 선생님만 가입할 수 있어요. 전체 관리자가 확인한 뒤 승인해요.</p>
      <TeacherSignupForm schools={schools} />
    </main>
  );
}
