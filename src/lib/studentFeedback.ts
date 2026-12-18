import "server-only";
import { sql } from "./db";
import { feedbackFor } from "./feedback";
import type { StudentFb } from "@/components/feedback/StudentFeedback";

/** 학생 화면용 피드백 (보낸 것만), 해석·지문 제목과 함께 */
export async function studentFeedback(enrollmentId: string, setId: string, onlyDay?: number): Promise<StudentFb[]> {
  const fbs = (await feedbackFor(enrollmentId, { sentOnly: true })).filter((f) => onlyDay === undefined || f.day === onlyDay);
  if (!fbs.length) return [];
  const [titles, trs] = await Promise.all([
    sql<{ day: number; title: string }[]>`select day, title from passages where set_id = ${setId}`,
    sql<{ day: number; translation: string | null }[]>`select day, translation from daily_records where enrollment_id = ${enrollmentId}`,
  ]);
  const t = new Map(titles.map((x) => [x.day, x.title]));
  const tr = new Map(trs.map((x) => [x.day, x.translation]));
  return fbs.map((f) => ({
    id: f.id, day: f.day, title: f.day ? t.get(f.day) ?? null : null, html: f.body_html, comments: f.comments,
    translation: f.day ? tr.get(f.day) ?? null : null, teacher: f.teacher_name,
    sentAt: f.sent_at ? new Date(f.sent_at).toISOString() : null, unread: !f.read_at,
  }));
}
