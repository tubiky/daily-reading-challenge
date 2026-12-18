"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteFeedback, deleteTemplate, saveFeedback, saveTemplate } from "@/app/actions/feedback";
import { CommentList, HighlightedText, shrinkImage, type SentenceComment } from "./shared";

type Template = { id: string; title: string; body_html: string };
type Props = {
  enrollmentId: string;
  day: number | null;               // null = 종합 피드백
  initial: { html: string; comments: SentenceComment[]; status: "draft" | "sent" | null; sentAt: string | null; readAt: string | null };
  translation?: string | null;      // 날짜별 피드백일 때 학생 해석 (문장 코멘트용)
  templates: Template[];
};

const COLORS = [
  { label: "빨강 글씨", cmd: "foreColor", value: "#c62828" },
  { label: "파랑 글씨", cmd: "foreColor", value: "#1565c0" },
  { label: "노랑 형광", cmd: "hiliteColor", value: "#fff176" },
  { label: "초록 형광", cmd: "hiliteColor", value: "#c8e6c9" },
];

function fmt(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function FeedbackEditor({ enrollmentId, day, initial, translation, templates: initTemplates }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const range = useRef<Range | null>(null);
  const [comments, setComments] = useState<SentenceComment[]>(initial.comments);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error" | "warn"; text: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [pending, start] = useTransition();
  const [templates, setTemplates] = useState(initTemplates);
  // 같은 화면의 다른 편집기에서 템플릿을 저장·삭제하면 새로 받은 목록으로 맞춘다
  useEffect(() => setTemplates(initTemplates), [initTemplates]);
  const [tplName, setTplName] = useState<string | null>(null);
  const [pick, setPick] = useState<{ quote: string } | null>(null);
  const [pickText, setPickText] = useState("");
  const [status, setStatus] = useState(initial.status);

  // 처음 내용 넣기 (contentEditable은 React가 관리하지 않게 한 번만 채운다)
  useEffect(() => { if (box.current) box.current.innerHTML = initial.html; }, [initial.html]);

  // 저장하지 않은 채 나가려 하면 경고
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  function remember() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && box.current?.contains(sel.anchorNode)) range.current = sel.getRangeAt(0).cloneRange();
  }
  function restore() {
    box.current?.focus();
    const sel = window.getSelection();
    if (range.current && sel) { sel.removeAllRanges(); sel.addRange(range.current); }
  }
  function exec(cmd: string, value?: string) {
    restore();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, value);
    remember(); setDirty(true);
  }

  async function addImages(files: File[]) {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return;
    setMsg(null);
    for (const f of imgs) {
      setUploading((n) => n + 1);
      try {
        const small = await shrinkImage(f);
        const fd = new FormData();
        fd.append("file", small, "image.jpg");
        const res = await fetch("/api/feedback-image", { method: "POST", body: fd });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || "이미지를 올리지 못했어요.");
        restore();
        document.execCommand("insertHTML", false, `<img src="${j.url}" alt=""><br>`);
        remember(); setDirty(true);
      } catch (e) {
        setMsg({ kind: "error", text: e instanceof Error ? e.message : "이미지를 올리지 못했어요." });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function save(send: boolean) {
    const html = box.current?.innerHTML ?? "";
    start(async () => {
      const r = await saveFeedback({ enrollmentId, day, html, comments, send });
      if (!r.ok) { setMsg({ kind: "error", text: r.error }); return; }
      setDirty(false);
      setStatus(r.status ?? (send ? "sent" : "draft"));
      setMsg({ kind: "ok", text: send ? "학생에게 보냈어요. 학생 화면에 ‘새 피드백’으로 표시돼요." : r.status === "sent" ? "고친 내용을 저장했어요. (이미 보낸 피드백이라 학생에게 바로 보여요)" : "임시 저장했어요. 아직 학생에게는 보이지 않아요." });
      router.refresh();
    });
  }

  function remove() {
    start(async () => {
      const r = await deleteFeedback(enrollmentId, day);
      if (!r.ok) { setMsg({ kind: "error", text: r.error }); return; }
      if (box.current) box.current.innerHTML = "";
      setComments([]); setDirty(false); setStatus(null);
      setMsg({ kind: "ok", text: "피드백을 지웠어요." });
      router.refresh();
    });
  }

  function insertTemplate(id: string) {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    restore();
    if (!range.current && box.current) { // 커서가 없으면 맨 끝에
      const r = document.createRange(); r.selectNodeContents(box.current); r.collapse(false);
      const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r);
    }
    document.execCommand("insertHTML", false, t.body_html);
    remember(); setDirty(true);
  }

  function storeTemplate() {
    const name = (tplName ?? "").trim();
    const html = box.current?.innerHTML ?? "";
    start(async () => {
      const r = await saveTemplate(name, html);
      if (!r.ok) { setMsg({ kind: "error", text: r.error }); return; }
      setTemplates((ts) => [{ id: r.id!, title: name, body_html: html }, ...ts]);
      setTplName(null);
      router.refresh();
      setMsg({ kind: "ok", text: `‘${name}’ 템플릿으로 저장했어요. 다른 학생 피드백에서 꺼내 쓸 수 있어요.` });
    });
  }

  function removeTemplate(id: string) {
    start(async () => {
      await deleteTemplate(id);
      setTemplates((ts) => ts.filter((t) => t.id !== id));
      router.refresh();
    });
  }

  // 학생 해석에서 글을 고르면 그 부분에 코멘트
  function onPickText() {
    const sel = window.getSelection();
    const q = sel?.toString().trim() ?? "";
    if (q.length >= 2) { setPick({ quote: q.slice(0, 500) }); setPickText(""); }
  }

  const sentLabel = status === "sent"
    ? <>보냄 {fmt(initial.sentAt)} · {initial.readAt ? <span className="badge ok">학생 읽음 {fmt(initial.readAt)}</span> : <span className="badge miss">아직 안 읽음</span>}</>
    : status === "draft" ? <span className="badge late">임시 저장됨 (학생에게 안 보임)</span> : <span className="muted">아직 작성 전</span>;

  return (
    <div className="fb-editor">
      <p className="small">{sentLabel}</p>

      {translation && (
        <div className="fb-translation">
          <p className="small muted" style={{ margin: "0 0 6px" }}>학생 해석에서 고칠 부분을 마우스로 끌어 고르면 그 부분에만 코멘트를 달 수 있어요.</p>
          <div className="fb-tr-text" onMouseUp={onPickText} onTouchEnd={() => setTimeout(onPickText, 50)}>
            <HighlightedText text={translation} comments={comments} />
          </div>
          {pick && (
            <div className="fb-pick">
              <span className="small">“{pick.quote.length > 50 ? pick.quote.slice(0, 50) + "…" : pick.quote}”에 코멘트</span>
              <textarea rows={2} value={pickText} onChange={(e) => setPickText(e.target.value)} placeholder="예: 관계대명사 which가 앞 문장 전체를 받아요." autoFocus />
              <div className="row">
                <button type="button" className="btn small" disabled={!pickText.trim()} onClick={() => {
                  setComments((cs) => [...cs, { quote: pick.quote, comment: pickText.trim() }]); setPick(null); setDirty(true);
                }}>코멘트 달기</button>
                <button type="button" className="btn small ghost" onClick={() => setPick(null)}>취소</button>
              </div>
            </div>
          )}
          <CommentList comments={comments} onDelete={(i) => { setComments((cs) => cs.filter((_, j) => j !== i)); setDirty(true); }} />
        </div>
      )}

      <div className="fb-toolbar" onMouseDown={(e) => { if ((e.target as HTMLElement).closest("button")) e.preventDefault(); }}>
        <button type="button" className="tb" title="굵게" onClick={() => exec("bold")}><b>B</b></button>
        <button type="button" className="tb" title="밑줄" onClick={() => exec("underline")}><u>U</u></button>
        {COLORS.map((c) => (
          <button key={c.value} type="button" className="tb" title={c.label} onClick={() => exec(c.cmd, c.value)}>
            <span className="swatch" style={c.cmd === "foreColor" ? { color: c.value } : { background: c.value }}>가</span>
          </button>
        ))}
        <button type="button" className="tb" title="서식 지우기" onClick={() => exec("removeFormat")}>지우개</button>
        <button type="button" className="tb" title="글머리 목록" onClick={() => exec("insertUnorderedList")}>• 목록</button>
        <button type="button" className="tb" title="번호 목록" onClick={() => exec("insertOrderedList")}>1. 목록</button>
        <button type="button" className="tb" title="이미지 넣기" onClick={() => { remember(); fileInput.current?.click(); }}>🖼 이미지</button>
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addImages([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {templates.length > 0 && (
          <select className="tb-select" value="" onChange={(e) => insertTemplate(e.target.value)} aria-label="템플릿 넣기">
            <option value="">템플릿 넣기…</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        )}
      </div>

      <div
        ref={box}
        className="fb-box"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        aria-label={day === null ? "종합 피드백" : `${day}일차 피드백`}
        data-placeholder={day === null ? "회차 전체에 대한 총평, 잘한 점과 보완할 점을 적어 주세요." : "구문·문법 해설, 발음·끊어 읽기, 칭찬 등을 적어 주세요. 이미지는 붙여넣기(Ctrl+V)나 끌어다 놓기로도 넣을 수 있어요."}
        onInput={() => { setDirty(true); remember(); }}
        onKeyUp={remember}
        onMouseUp={remember}
        onBlur={remember}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (files.some((f) => f.type.startsWith("image/"))) { e.preventDefault(); remember(); addImages(files); return; }
          // 다른 곳에서 복사한 글의 지저분한 서식은 빼고 글자만 붙인다
          const text = e.clipboardData.getData("text/plain");
          if (text) { e.preventDefault(); document.execCommand("insertText", false, text); }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const files = [...e.dataTransfer.files];
          if (!files.length) return;
          e.preventDefault();
          const pos = (document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint?.(e.clientX, e.clientY);
          if (pos) range.current = pos;
          addImages(files);
        }}
      />
      {uploading > 0 && <p className="small muted">이미지 올리는 중… ({uploading}개)</p>}

      {msg && <div className={"msg " + msg.kind}>{msg.text}</div>}

      <div className="row" style={{ marginTop: 10 }}>
        <button type="button" className="btn" disabled={pending || uploading > 0} onClick={() => save(true)}>
          {status === "sent" ? "고쳐서 다시 보내기" : "학생에게 보내기"}
        </button>
        <button type="button" className="btn ghost" disabled={pending || uploading > 0} onClick={() => save(false)}>
          {status === "sent" ? "조용히 고치기" : "임시 저장"}
        </button>
        {tplName === null
          ? <button type="button" className="btn ghost" disabled={pending} onClick={() => setTplName("")}>템플릿으로 저장</button>
          : (
            <span className="row" style={{ gap: 6 }}>
              <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="템플릿 이름 (예: 관계대명사 해설)" style={{ width: 220 }} autoFocus />
              <button type="button" className="btn small" disabled={pending || !tplName.trim()} onClick={storeTemplate}>이 이름으로 저장</button>
              <button type="button" className="btn small ghost" onClick={() => setTplName(null)}>취소</button>
            </span>
          )}
        <span className="spacer" />
        {status && <button type="button" className="btn small ghost danger" disabled={pending} onClick={remove}>피드백 지우기</button>}
      </div>
      {dirty && <p className="small muted">저장하지 않은 변경 내용이 있어요.</p>}

      {templates.length > 0 && (
        <details className="small" style={{ marginTop: 8 }}>
          <summary>내 템플릿 관리 ({templates.length}개)</summary>
          <ul>
            {templates.map((t) => (
              <li key={t.id} className="row" style={{ gap: 6 }}>
                {t.title} <button type="button" className="btn small ghost" disabled={pending} onClick={() => removeTemplate(t.id)}>삭제</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
