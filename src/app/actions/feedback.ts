"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireStudent, requireTeacher } from "@/lib/auth";
import { cleanComments, cleanHtml, isEmpty } from "@/lib/feedback";

type Result = { ok: true; status?: "draft" | "sent" } | { ok: false; error: string };

/** 교사가 이 참여(학생×회차)를 볼 수 있는지 */
async function canTeach(enrollmentId: string) {
  const t = await requireTeacher();
  const [e] = await sql<{ id: string; cohort_id: string; school_id: string; days: number }[]>`
    select e.id, e.cohort_id, c.school_id, array_length(c.dates, 1) as days
    from enrollments e join cohorts c on c.id = e.cohort_id where e.id = ${enrollmentId}`;
  if (!e || (t.role !== "super" && e.school_id !== t.school_id)) return null;
  return { t, e };
}

/**
 * 피드백 저장. send=false 는 임시 저장(학생에게 안 보임), send=true 는 학생에게 보내기.
 * 이미 보낸 피드백을 고쳐서 다시 보내면 학생에게 다시 "새 피드백"으로 표시된다.
 */
export async function saveFeedback(input: {
  enrollmentId: string; day: number | null; html: string; comments: unknown; send: boolean;
}): Promise<Result> {
  const ctx = await canTeach(input.enrollmentId);
  if (!ctx) return { ok: false, error: "권한이 없어요." };
  const day = input.day === null ? null : Number(input.day);
  if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= ctx.e.days)) return { ok: false, error: "날짜가 올바르지 않아요." };
  const html = cleanHtml(input.html ?? "");
  const comments = cleanComments(input.comments);
  if (input.send && isEmpty(html, comments)) return { ok: false, error: "보낼 내용이 없어요. 글이나 이미지를 넣어 주세요." };

  const status = input.send ? "sent" : "draft";
  const [existing] = await sql<{ id: string; status: string }[]>`
    select id, status from feedback where enrollment_id = ${input.enrollmentId} and coalesce(day, 0) = ${day ?? 0}`;
  if (existing) {
    // 이미 보낸 피드백을 임시 저장으로 되돌리지는 않는다 (학생이 보던 것이 사라지지 않도록)
    const nextStatus = existing.status === "sent" ? "sent" : status;
    await sql`update feedback set body_html = ${html}, comments = ${sql.json(comments)}, status = ${nextStatus},
      teacher_id = ${ctx.t.id}, updated_at = now(),
      sent_at = case when ${input.send} then now() else sent_at end,
      read_at = case when ${input.send} then null else read_at end
      where id = ${existing.id}`;
    revalidatePath(`/admin/cohorts/${ctx.e.cohort_id}`, "layout");
    return { ok: true, status: nextStatus as "draft" | "sent" };
  }
  await sql`insert into feedback (enrollment_id, day, body_html, comments, status, teacher_id, sent_at)
    values (${input.enrollmentId}, ${day}, ${html}, ${sql.json(comments)}, ${status}, ${ctx.t.id}, ${input.send ? sql`now()` : null})`;
  revalidatePath(`/admin/cohorts/${ctx.e.cohort_id}`, "layout");
  return { ok: true, status };
}

export async function deleteFeedback(enrollmentId: string, day: number | null): Promise<Result> {
  const ctx = await canTeach(enrollmentId);
  if (!ctx) return { ok: false, error: "권한이 없어요." };
  await sql`delete from feedback where enrollment_id = ${enrollmentId} and coalesce(day, 0) = ${day ?? 0}`;
  revalidatePath(`/admin/cohorts/${ctx.e.cohort_id}`, "layout");
  return { ok: true };
}

export async function saveTemplate(title: string, html: string): Promise<Result & { id?: string }> {
  const t = await requireTeacher();
  const name = String(title ?? "").trim().slice(0, 60);
  const body = cleanHtml(html ?? "");
  if (!name) return { ok: false, error: "템플릿 이름을 적어 주세요." };
  if (isEmpty(body, [])) return { ok: false, error: "저장할 내용이 없어요." };
  const [n] = await sql<{ n: number }[]>`select count(*)::int as n from feedback_templates where teacher_id = ${t.id}`;
  if ((n?.n ?? 0) >= 100) return { ok: false, error: "템플릿은 100개까지 저장할 수 있어요." };
  const [r] = await sql<{ id: string }[]>`insert into feedback_templates (teacher_id, title, body_html) values (${t.id}, ${name}, ${body}) returning id`;
  return { ok: true, id: r.id };
}

export async function deleteTemplate(id: string): Promise<Result> {
  const t = await requireTeacher();
  await sql`delete from feedback_templates where id = ${id} and teacher_id = ${t.id}`;
  return { ok: true };
}

/** 학생이 피드백을 열어 보면 읽음 표시 */
export async function markFeedbackRead(ids: string[]) {
  const s = await requireStudent();
  if (!Array.isArray(ids) || !ids.length) return;
  await sql`update feedback f set read_at = now()
    from enrollments e
    where f.enrollment_id = e.id and e.student_id = ${s.id} and f.id = any(${ids.slice(0, 100)}::uuid[])
      and f.status = 'sent' and f.read_at is null`;
  revalidatePath("/app", "layout");
}
