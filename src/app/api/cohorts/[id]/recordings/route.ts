import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentTeacher } from "@/lib/auth";
import { getCohort } from "@/lib/data";

export const runtime = "nodejs";

/**
 * 회차 녹음 내려받기 목록. 브라우저가 이 목록대로 파일을 하나씩 받아 zip으로 묶는다.
 * (서버에서 zip을 만들면 Vercel 응답 크기 제한(약 4.5MB)에 걸리기 때문)
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await currentTeacher();
  if (!t || t.status !== "approved") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  const c = await getCohort(id);
  if (!c || (t.role !== "super" && c.school_id !== t.school_id)) return NextResponse.json({ error: "회차를 찾을 수 없어요." }, { status: 404 });

  const rows = await sql<{ student_no: string; name: string; day: number; recording_path: string }[]>`
    select s.student_no, s.name, d.day, d.recording_path
    from daily_records d join enrollments e on e.id = d.enrollment_id join students s on s.id = e.student_id
    where e.cohort_id = ${c.id} and d.recording_path is not null
    order by s.student_no, d.day`;
  const clean = (x: string) => x.replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40);
  const files = rows.map((r) => {
    const ext = (r.recording_path.match(/\.(\w+)$/)?.[1] ?? "webm").toLowerCase();
    const date = c.dates[r.day - 1] ?? "";
    return {
      name: `${clean(r.student_no)}_${clean(r.name)}/${date}_${String(r.day).padStart(2, "0")}일차.${ext}`,
      url: `/api/file?p=${encodeURIComponent(r.recording_path)}`,
    };
  });
  return NextResponse.json({ title: c.title, files, generatedAt: new Date().toISOString() });
}
