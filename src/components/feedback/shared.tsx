"use client";
import { useEffect, useState, type ReactNode } from "react";

export type SentenceComment = { quote: string; comment: string };

/** 해석 글에서 코멘트가 달린 부분을 번호와 함께 형광 표시 */
export function HighlightedText({ text, comments }: { text: string; comments: SentenceComment[] }) {
  const spans: { start: number; end: number; n: number }[] = [];
  comments.forEach((c, i) => {
    let from = 0;
    // 이미 표시한 구간과 겹치지 않는 첫 위치를 찾는다
    for (;;) {
      const at = text.indexOf(c.quote, from);
      if (at < 0) return;
      const end = at + c.quote.length;
      if (!spans.some((s) => at < s.end && end > s.start)) { spans.push({ start: at, end, n: i + 1 }); return; }
      from = at + 1;
    }
  });
  spans.sort((a, b) => a.start - b.start);
  const out: ReactNode[] = [];
  let pos = 0;
  for (const s of spans) {
    if (s.start > pos) out.push(text.slice(pos, s.start));
    out.push(<mark key={s.start} className="fb-quote">{text.slice(s.start, s.end)}<sup>{s.n}</sup></mark>);
    pos = s.end;
  }
  out.push(text.slice(pos));
  return <>{out}</>;
}

export function CommentList({ comments, onDelete }: { comments: SentenceComment[]; onDelete?: (i: number) => void }) {
  if (!comments.length) return null;
  return (
    <ol className="fb-comments">
      {comments.map((c, i) => (
        <li key={i}>
          <span className="fb-q">“{c.quote.length > 40 ? c.quote.slice(0, 40) + "…" : c.quote}”</span>
          <span className="fb-c">{c.comment}</span>
          {onDelete && <button type="button" className="btn small ghost" onClick={() => onDelete(i)}>삭제</button>}
        </li>
      ))}
    </ol>
  );
}

/** 피드백 본문 보여 주기. 이미지를 누르면 크게 본다. (본문은 서버에서 허용한 태그만 남긴 HTML) */
export function FeedbackBody({ html }: { html: string }) {
  const [big, setBig] = useState<string | null>(null);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);
  return (
    <>
      <div
        className="fb-body"
        onClick={(e) => { const t = e.target as HTMLElement; if (t.tagName === "IMG") setBig((t as HTMLImageElement).src); }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {big && (
        <div className="lightbox" role="dialog" aria-label="이미지 크게 보기" onClick={() => setBig(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={big} alt="" />
          <span className="small">화면을 누르면 닫혀요</span>
        </div>
      )}
    </>
  );
}

/** 긴 변을 maxSide 이하로 줄여 JPEG로 만든다 (사진·캡처 모두 충분히 선명) */
export async function shrinkImage(file: Blob, maxSide = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 600_000 && (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp")) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("이미지 변환 실패"))), "image/jpeg", 0.88));
}
