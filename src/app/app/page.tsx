import Link from "next/link";
import { sql } from "@/lib/db";
import { currentEnrollment } from "@/lib/student";
import { getPassage, getRecords, stateOfDay, steps } from "@/lib/data";
import { fmtDate, kstToday } from "@/lib/time";
import JoinForm from "./JoinForm";
import { unreadCount } from "@/lib/feedback";

export const dynamic = "force-dynamic";

export default async function StudentHome() {
  const { st, all, active } = await currentEnrollment();
  const pending = all.filter((e) => e.status === "pending");
  const openCohorts = await sql<{ id: string; title: string }[]>`
    select c.id, c.title from cohorts c
    where c.school_id = ${st.school_id} and c.signup_open
      and not exists (select 1 from enrollments e where e.cohort_id = c.id and e.student_id = ${st.id})
    order by c.created_at desc`;

  if (!active) {
    return (
      <main className="container narrow">
        <h1>{st.name} 학생, 반가워요</h1>
        {pending.length > 0 && (
          <div className="msg info">
            <b>{pending.map((p) => p.title).join(", ")}</b> 참여 신청을 선생님이 확인하고 있어요. 승인되면 이 화면에 과제가 나타나요.
          </div>
        )}
        {openCohorts.length > 0 ? (
          <JoinForm cohorts={openCohorts} />
        ) : (
          !pending.length && <div className="msg warn">지금 참여 신청을 받는 챌린지가 없어요. 선생님께 여쭤봐 주세요.</div>
        )}
      </main>
    );
  }

  const records = await getRecords(active.id);
  const byDay = new Map(records.map((r) => [r.day, r]));
  const today = kstToday();
  const todayIdx = active.dates.indexOf(today);
  const todayDay = todayIdx >= 0 ? todayIdx + 1 : null;
  const todayPassage = todayDay ? await getPassage(active.set_id, todayDay) : null;
  const lateDays = active.dates
    .map((_, i) => i + 1)
    .filter((d) => stateOfDay(active, d, today) === "late" && !byDay.get(d)?.completed_at);
  const done = records.filter((r) => r.completed_at).length;
  const unread = await unreadCount(st.id);

  return (
    <main className="container">
      <div className="row">
        <div>
          <h1>{active.title}</h1>
          <p className="muted small">{active.set_label} · 별명 {active.nickname} · 완료 {done}/{active.dates.length}일</p>
        </div>
      </div>

      {unread > 0 && (
        <Link href="/app/feedback" className="msg info fb-alert">
          💬 선생님이 보낸 <b>새 피드백 {unread}개</b>가 있어요. 눌러서 확인해 보세요.
        </Link>
      )}

      {todayPassage && todayDay ? (
        <div className="card">
          <p className="small muted">오늘의 지문 · {todayDay}일차 · {fmtDate(today)}</p>
          <h2 style={{ marginTop: 0 }}>{todayPassage.title}</h2>
          <p className="muted small">{todayPassage.field} · {todayPassage.word_count} words</p>
          <StepBar s={steps(byDay.get(todayDay))} />
          <Link className="btn" href={`/app/day/${todayDay}`}>
            {byDay.get(todayDay)?.completed_at ? "다시 보기" : byDay.get(todayDay)?.listen_done_at ? "이어서 하기" : "시작하기"}
          </Link>
        </div>
      ) : (
        <div className="msg info">
          {today < active.dates[0]
            ? `챌린지는 ${fmtDate(active.dates[0])}에 시작해요.`
            : today > active.dates[active.dates.length - 1]
              ? "챌린지가 끝났어요. 수고 많았어요!"
              : "오늘은 쉬는 날이에요."}
        </div>
      )}

      {lateDays.length > 0 && (
        <div className="msg warn">
          아직 마치지 않은 지문이 있어요: {lateDays.map((d) => (
            <Link key={d} href={`/app/day/${d}`} style={{ marginRight: 8 }}>{d}일차</Link>
          ))} 다음 운영일 밤 12시까지 하면 지각 제출로 기록돼요.
        </div>
      )}

      <h2>전체 일정</h2>
      <div className="cal">
        {active.dates.map((d, i) => {
          const day = i + 1;
          const r = byDay.get(day);
          const state = stateOfDay(active, day, today);
          const cls = r?.vocab_done_at && r.completed_at ? "deep" : r?.completed_at ? (r.late ? "late" : "ok") : state === "closed" ? "miss" : "";
          const label = cls === "deep" ? "심화 완료" : cls === "ok" ? "완료" : cls === "late" ? "지각 완료" : cls === "miss" ? "미완료" : state === "locked" ? "예정" : "진행 중";
          const inner = (
            <>
              <b>{day}일차</b>
              <br />
              <span className="small">{fmtDate(d)}</span>
              <br />
              <span className="small">{label}</span>
            </>
          );
          return state === "locked" || state === "closed" ? (
            <div key={day} className={cls}>{inner}</div>
          ) : (
            <Link key={day} href={`/app/day/${day}`} style={{ textDecoration: "none", color: "inherit" }}>
              <div className={cls}>{inner}</div>
            </Link>
          );
        })}
      </div>

      {openCohorts.length > 0 && <JoinForm cohorts={openCohorts} />}
    </main>
  );
}

function StepBar({ s }: { s: { listen: boolean; read: boolean; translate: boolean; vocab: boolean } }) {
  const items: [string, boolean][] = [["듣기", s.listen], ["읽기", s.read], ["해석", s.translate], ["단어", s.vocab]];
  return (
    <div className="steps">
      {items.map(([t, d]) => (
        <div key={t} className={"step" + (d ? " done" : "")}>
          <b>{t}</b>
          {d ? "완료" : "전"}
        </div>
      ))}
    </div>
  );
}
