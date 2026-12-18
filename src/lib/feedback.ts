import "server-only";
import sanitizeHtml from "sanitize-html";
import { sql } from "./db";

export type SentenceComment = { quote: string; comment: string };
export type Feedback = {
  id: string; enrollment_id: string; day: number | null; body_html: string;
  comments: SentenceComment[]; status: "draft" | "sent";
  updated_at: Date; sent_at: Date | null; read_at: Date | null; teacher_name: string | null;
};
export type Template = { id: string; title: string; body_html: string };

/** 피드백 이미지는 이 형태의 주소만 허용 (사이트 안에 저장된 이미지) */
export const FEEDBACK_IMG = /^\/api\/file\?p=feedback%2F[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** 교사가 쓴 서식 있는 글에서 허용한 태그·서식만 남긴다 (학생 화면에 그대로 보여 주므로) */
export function cleanHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ["p", "div", "br", "b", "strong", "u", "i", "em", "span", "mark", "ul", "ol", "li", "img", "h3", "h4", "blockquote"],
    allowedAttributes: { span: ["style"], mark: ["style"], img: ["src", "alt"], div: ["style"], p: ["style"] },
    allowedStyles: {
      "*": {
        color: [/^#[0-9a-f]{3,6}$/i, /^rgb\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\)$/],
        "background-color": [/^#[0-9a-f]{3,6}$/i, /^rgb\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\)$/],
        "font-weight": [/^(bold|[4-9]00)$/],
        "text-decoration": [/^underline$/],
        "text-decoration-line": [/^underline$/],
        "text-align": [/^(left|center|right)$/],
      },
    },
    exclusiveFilter: (f) => f.tag === "img" && !FEEDBACK_IMG.test(f.attribs.src ?? ""),
  }).slice(0, 100_000);
}

export function cleanComments(raw: unknown): SentenceComment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => ({ quote: String(c?.quote ?? "").trim().slice(0, 500), comment: String(c?.comment ?? "").trim().slice(0, 2000) }))
    .filter((c) => c.quote && c.comment)
    .slice(0, 50);
}

/** 내용이 비었는지 (태그만 있고 글·이미지·코멘트가 없는 경우) */
export function isEmpty(html: string, comments: SentenceComment[]) {
  return !comments.length && !/<img/i.test(html) && !html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

export async function feedbackFor(enrollmentId: string, opts: { sentOnly?: boolean } = {}) {
  return sql<Feedback[]>`
    select f.id, f.enrollment_id, f.day, f.body_html, f.comments, f.status, f.updated_at, f.sent_at, f.read_at, t.name as teacher_name
    from feedback f left join teachers t on t.id = f.teacher_id
    where f.enrollment_id = ${enrollmentId} ${opts.sentOnly ? sql`and f.status = 'sent'` : sql``}
    order by f.day nulls first`;
}

export async function unreadCount(studentId: string) {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from feedback f join enrollments e on e.id = f.enrollment_id
    where e.student_id = ${studentId} and f.status = 'sent' and f.read_at is null`;
  return r?.n ?? 0;
}

export async function templatesFor(teacherId: string) {
  return sql<Template[]>`select id, title, body_html from feedback_templates where teacher_id = ${teacherId} order by created_at desc`;
}
