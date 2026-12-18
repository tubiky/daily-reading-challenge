"use client";
import { useEffect } from "react";
import { markFeedbackRead } from "@/app/actions/feedback";
import { CommentList, FeedbackBody, HighlightedText, type SentenceComment } from "./shared";

export type StudentFb = {
  id: string; day: number | null; title: string | null; html: string; comments: SentenceComment[];
  translation: string | null; teacher: string | null; sentAt: string | null; unread: boolean;
};

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
}

/** 학생에게 보이는 피드백 묶음. 화면에 나타나면 읽음으로 표시한다. */
export default function StudentFeedback({ items, showHeading = true }: { items: StudentFb[]; showHeading?: boolean }) {
  useEffect(() => {
    const ids = items.filter((f) => f.unread).map((f) => f.id);
    if (ids.length) markFeedbackRead(ids);
  }, [items]);

  return (
    <>
      {items.map((f) => (
        <article key={f.id} id={f.day === null ? "total" : `day-${f.day}`} className={"card fb-card" + (f.unread ? " fb-new" : "")}>
          {showHeading && (
            <h2 style={{ marginTop: 0 }}>
              {f.day === null ? "종합 피드백" : `${f.day}일차 · ${f.title ?? ""}`} {f.unread && <span className="badge new">새 피드백</span>}
            </h2>
          )}
          <p className="small muted" style={{ marginTop: 0 }}>{f.teacher ? `${f.teacher} 선생님 · ` : ""}{fmt(f.sentAt)}</p>
          {f.translation && f.comments.length > 0 && (
            <div className="fb-translation">
              <p className="small muted" style={{ margin: "0 0 6px" }}>내 해석 (형광 표시한 부분에 선생님 코멘트가 있어요)</p>
              <div className="fb-tr-text"><HighlightedText text={f.translation} comments={f.comments} /></div>
              <CommentList comments={f.comments} />
            </div>
          )}
          <FeedbackBody html={f.html} />
        </article>
      ))}
    </>
  );
}
