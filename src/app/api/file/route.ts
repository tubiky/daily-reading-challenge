import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { readFile } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * 저장된 파일 내려받기.
 * - 녹음: 본인 학생, 같은 학교 교사, 전체 관리자만
 * - 지문 음성(audio/…): 로그인한 사용자 모두
 * - 피드백 이미지(feedback/<무작위 id>): 로그인한 사용자 모두 (주소를 아는 사람만 볼 수 있음)
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") ?? "";
  const s = await getSession();
  if (!s) return new NextResponse("로그인이 필요해요.", { status: 401 });

  if (p.startsWith("recordings/")) {
    const [r] = await sql`
      select e.student_id, c.school_id from daily_records d
      join enrollments e on e.id = d.enrollment_id join cohorts c on c.id = e.cohort_id
      where d.recording_path = ${p}`;
    if (!r) return new NextResponse("없음", { status: 404 });
    let ok = s.kind === "student" && s.id === r.student_id;
    if (s.kind === "teacher") {
      const [t] = await sql`select role, school_id, status from teachers where id = ${s.id}`;
      ok = !!t && t.status === "approved" && (t.role === "super" || t.school_id === r.school_id);
    }
    if (!ok) return new NextResponse("권한이 없어요.", { status: 403 });
  } else if (!p.startsWith("audio/") && !/^feedback\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(p)) {
    return new NextResponse("없음", { status: 404 });
  }

  const f = await readFile(p);
  if (!f) return new NextResponse("파일을 찾을 수 없어요.", { status: 404 });
  return new NextResponse(new Uint8Array(f.data), {
    headers: { "Content-Type": f.contentType, "Cache-Control": p.startsWith("feedback/") ? "private, max-age=86400, immutable" : "private, max-age=300" },
  });
}
