import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { requireCohortAccess } from "@/lib/admin";
import { getPassage, getRecords, getVocab, stateOfDay } from "@/lib/data";
import { cellFor, readingSecs } from "@/lib/status";
import { fmtDate, fmtSecs } from "@/lib/time";
import type { TypingStats } from "@/lib/suspicion";
import ResetPassword from "./ResetPassword";
import FeedbackEditor from "@/components/feedback/FeedbackEditor";
import { feedbackFor, templatesFor } from "@/lib/feedback";

export const dynamic = "force-dynamic";

export default async function StudentDetail({ params, searchParams }: {
  params: Promise<{ id: string; eid: string }>; searchParams: Promise<{ day?: string }>;
}) {
  const { id, eid } = await params;
  const { day: dayQ } = await searchParams;
  const { t, c } = await requireCohortAccess(id);
  const [m] = await sql<{ id: string; nickname: string; name: string; student_no: string; student_id: string }[]>`
    select e.id, e.nickname, s.name, s.student_no, s.id as student_id from enrollments e join students s on s.id = e.student_id
    where e.id = ${eid} and e.cohort_id = ${c.id}`;
  if (!m) notFound();
  const recs = await getRecords(m.id);
  const by = new Map(recs.map((r) => [r.day, r]));
  const lastDone = [...recs].reverse().find((r) => r.listen_done_at)?.day;
  const day = Number(dayQ) || lastDone || 1;
  const passage = await getPassage(c.set_id, day);
  const vocab = passage ? await getVocab(passage.id) : [];
  const r = by.get(day);
  const ts = r?.typing_stats as TypingStats | null;
  const sus = r?.suspicion as { level: string; score: number; reasons: string[] } | null;
  const est = passage ? readingSecs(passage.word_count) : 60;
  const vById = new Map(vocab.map((v) => [v.id, v]));
  const [fbs, templates] = await Promise.all([feedbackFor(m.id), templatesFor(t.id)]);
  const fbByDay = new Map(fbs.map((f) => [f.day ?? 0, f]));
  const init = (d: number) => {
    const f = fbByDay.get(d);
    return {
      html: f?.body_html ?? "", comments: f?.comments ?? [], status: f?.status ?? null,
      sentAt: f?.sent_at ? new Date(f.sent_at).toISOString() : null, readAt: f?.read_at ? new Date(f.read_at).toISOString() : null,
    };
  };
  const tpl = templates.map((x) => ({ id: x.id, title: x.title, body_html: x.body_html }));

  return (
    <main className="container">
      <p className="small muted"><Link href={`/admin/cohorts/${c.id}`}>{c.title}</Link> › {m.student_no} {m.name}</p>
      <h1>{m.student_no} {m.name} <span className="muted small">(별명 {m.nickname})</span></h1>
      <p className="muted">완료 {recs.filter((x) => x.completed_at).length}일 · 심화 완료 {recs.filter((x) => x.completed_at && x.vocab_done_at).length}일</p>

      <div className="row" style={{ gap: 4 }}>
        {c.dates.map((d, i) => {
          const cell = cellFor(by.get(i + 1), stateOfDay(c, i + 1), est);
          return (
            <Link key={i} href={`?day=${i + 1}`} title={fmtDate(d)} style={{ textDecoration: "none", outline: i + 1 === day ? "2px solid var(--brand)" : undefined, borderRadius: 6, position: "relative" }}>
              <span className={"dot " + cell.cls}>{i + 1}</span>
              {fbByDay.get(i + 1) && <span className={"fb-mark " + fbByDay.get(i + 1)!.status} title={fbByDay.get(i + 1)!.status === "sent" ? "피드백 보냄" : "피드백 임시 저장"} />}
            </Link>
          );
        })}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{day}일차 · {fmtDate(c.dates[day - 1])} · {passage?.title}</h2>
        {!r ? <p className="muted">아직 시작하지 않았어요.</p> : (
          <>
            <p>
              듣기 {r.listen_done_at ? <span className="badge ok">완료 ({r.listen_plays}회 재생)</span> : <span className="badge miss">전</span>}{" "}
              읽기 {r.read_done_at ? <span className="badge ok">완료</span> : <span className="badge miss">전</span>}{" "}
              해석 {r.translation_submitted_at ? <span className="badge ok">완료</span> : <span className="badge miss">전</span>}{" "}
              단어 {r.vocab_done_at ? <span className="badge deep">{r.vocab_score}/10</span> : <span className="badge miss">전</span>}{" "}
              {r.completed_at && (r.late ? <span className="badge late">지각 완료</span> : <span className="badge ok">완료</span>)}
            </p>

            <h3>녹음</h3>
            {r.recording_path ? (
              <div className="row">
                <audio controls preload="none" src={`/api/file?p=${encodeURIComponent(r.recording_path)}`} style={{ maxWidth: "100%" }} />
                <span className="small muted">{Math.round(Number(r.recording_secs ?? 0))}초 (예상 낭독 시간 약 {est}초)</span>
                {Number(r.recording_secs ?? 0) < est * 0.5 && <span className="flag small">⚑ 짧은 녹음</span>}
              </div>
            ) : r.recording_secs ? <p className="muted">녹음은 내려받아 보관한 뒤 서버에서 지웠어요. (보관한 zip 파일에서 들을 수 있어요)</p> : <p className="muted">녹음 없음</p>}

            <h3>해석 <span className="small muted">· 걸린 시간 {fmtSecs(r.translation_secs)}{passage && r.translation_secs ? ` · 분당 ${Math.round((passage.word_count / r.translation_secs) * 60)}단어` : ""}</span></h3>
            {r.translation ? <p style={{ whiteSpace: "pre-wrap", background: "#fafbfc", padding: 12, borderRadius: 8 }}>{r.translation}</p> : <p className="muted">아직 없음</p>}

            {ts && (
              <>
                <h3>직접 해석 확인 <span className="small muted">(선생님만 보임)</span></h3>
                {sus && sus.level !== "none" ? (
                  <div className={"msg " + (sus.level === "high" ? "error" : "warn")}>⚑ {sus.level === "high" ? "의심 높음" : "확인 필요"} · {sus.reasons.join(", ")}</div>
                ) : <div className="msg ok">특이 사항 없음</div>}
                <div className="table-wrap">
                  <table>
                    <tbody>
                      <tr><th>입력한 글자 / 지운 글자</th><td>{ts.insertedChars} / {ts.deletedChars}</td><th>붙여넣기 시도</th><td>{ts.pasteAttempts}회</td></tr>
                      <tr><th>한 번에 많은 입력</th><td>{ts.bigInserts}회</td><th>5초 이상 멈춤</th><td>{ts.pauses}회</td></tr>
                      <tr><th>화면 이탈</th><td>{ts.blurCount}회 ({ts.hiddenSecs}초)</td><th>이탈 직후 몰아서 입력</th><td>{ts.burstAfterBlur}회</td></tr>
                      <tr><th>입력 속도 고르기(변동 계수)</th><td>{ts.intervalCv ?? "-"}</td><th>판단 점수</th><td>{sus?.score ?? 0}</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="small muted">의심 표시는 참고용이에요. 녹음과 해석 내용을 함께 보고 판단해 주세요.</p>
              </>
            )}

            {r.vocab_answers && (
              <>
                <h3>단어 테스트 · 철자 {r.vocab_score}/10</h3>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>단어</th><th>철자 답</th><th>예문 해석</th><th>예시 해석</th></tr></thead>
                    <tbody>
                      {r.vocab_answers.spelling.map((a, i) => {
                        const v = vById.get(a.vocabId);
                        const ex = r.vocab_answers?.examples.find((x) => x.vocabId === a.vocabId);
                        return (
                          <tr key={i}>
                            <td className="vw">{v?.word}</td>
                            <td>{a.answer || "-"} {a.correct ? <span className="badge ok">정답</span> : <span className="badge bad">오답</span>}</td>
                            <td>{ex?.answer}</td>
                            <td className="small muted">{v?.example_ko}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {r && (r.translation || r.recording_path) && (
        <div className="card" id="feedback-day">
          <h2 style={{ marginTop: 0 }}>{day}일차 피드백</h2>
          <FeedbackEditor key={`${m.id}-${day}`} enrollmentId={m.id} day={day} initial={init(day)} translation={r.translation} templates={tpl} />
        </div>
      )}

      <div className="card" id="feedback-total">
        <h2 style={{ marginTop: 0 }}>종합 피드백 <span className="small muted">· 회차 전체에 대한 총평</span></h2>
        <FeedbackEditor key={`${m.id}-total`} enrollmentId={m.id} day={null} initial={init(0)} templates={tpl} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>비밀번호 초기화</h3>
        <ResetPassword studentId={m.student_id} />
      </div>
    </main>
  );
}
