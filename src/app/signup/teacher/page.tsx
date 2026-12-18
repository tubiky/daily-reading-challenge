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
      <div className="msg info small">
        학교에 올릴 <b>운영 계획서 초안</b>을 미리 받아 보세요:{" "}
        <a href="/api/resources/plan-hwp" download>한글(.hwp)</a> · <a href="/api/resources/plan-hwpx" download>예비용(.hwpx)</a>
      </div>
      <TeacherSignupForm schools={schools} />
    </main>
  );
}
