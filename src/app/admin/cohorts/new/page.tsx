import { sql } from "@/lib/db";
import { requireTeacher } from "@/lib/auth";
import NewCohortForm from "./NewCohortForm";

export const dynamic = "force-dynamic";

export default async function NewCohort() {
  const t = await requireTeacher();
  const sets = await sql<{ id: string; label: string }[]>`select id, label from passage_sets order by sort`;
  const schools = t.role === "super" ? await sql<{ id: string; name: string; city: string }[]>`select id, name, city from schools where active order by city, name` : [];
  return (
    <main className="container narrow">
      <h1>새 회차 만들기</h1>
      <p className="muted">시작일부터 평일만 골라 20일치 지문 공개 날짜를 자동으로 정해요. 공휴일은 빼 주세요.</p>
      <NewCohortForm sets={sets} schools={schools} defaultSchool={t.school_id ?? ""} />
    </main>
  );
}
