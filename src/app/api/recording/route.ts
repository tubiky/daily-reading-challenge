import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getCohort, ensureRecord, stateOfDay } from "@/lib/data";
import { saveFile } from "@/lib/storage";

export const runtime = "nodejs";
const MAX = 4 * 1024 * 1024; // Vercel 요청 크기 제한(4.5MB) 안쪽

/** 학생 녹음 파일 업로드 */
export async function POST(req: Request) {
  const s = await getSession();
  if (s?.kind !== "student") return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
  const form = await req.formData();
  const enrollmentId = String(form.get("enrollmentId") ?? "");
  const day = Number(form.get("day"));
  const secs = Number(form.get("secs"));
  const file = form.get("file");
  if (!(file instanceof Blob) || !file.size) return NextResponse.json({ error: "녹음 파일이 없어요." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "녹음이 너무 길어요. 다시 녹음해 주세요." }, { status: 400 });

  const [e] = await sql`select e.id, e.cohort_id, st.school_id, st.student_no
    from enrollments e join students st on st.id = e.student_id
    where e.id = ${enrollmentId} and e.student_id = ${s.id} and e.status = 'approved'`;
  if (!e) return NextResponse.json({ error: "참여 정보를 찾을 수 없어요." }, { status: 403 });
  const c = await getCohort(e.cohort_id);
  const state = c ? stateOfDay(c, day) : "locked";
  if (state === "locked" || state === "closed") return NextResponse.json({ error: "지금은 제출할 수 없는 지문이에요." }, { status: 403 });

  const rec = await ensureRecord(enrollmentId, day);
  if (!rec.listen_done_at) return NextResponse.json({ error: "듣기를 먼저 마쳐 주세요." }, { status: 400 });

  const type = file.type || "audio/webm";
  const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
  const path = `recordings/${e.cohort_id}/${e.student_no}_${enrollmentId.slice(0, 8)}/day${String(day).padStart(2, "0")}.${ext}`;
  await saveFile(path, Buffer.from(await file.arrayBuffer()), type);
  await sql`update daily_records set recording_path = ${path}, recording_secs = ${Number.isFinite(secs) ? secs : null}, recording_at = now(), updated_at = now()
            where id = ${rec.id}`;
  return NextResponse.json({ ok: true });
}
