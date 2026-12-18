import "server-only";
import { sql } from "./db";
import { stateOfDay, type Cohort, type DailyRecord } from "./data";
import { cellFor, readingSecs } from "./status";

export type DayStat = {
  day: number; date: string; state: string; status: string; // 심화 완료·완료·지각 완료·진행 중·미완료·""
  trSecs: number | null; wpm: number | null; vocab: number | null; recSecs: number | null; suspicion: string; flagged: boolean;
};
export type StudentStat = {
  enrollmentId: string; studentNo: string; name: string; nickname: string;
  done: number; deep: number; late: number; missed: number;
  avgTrSecs: number | null; avgWpm: number | null; avgVocab: number | null; flagged: number;
  firstHalfWpm: number | null; secondHalfWpm: number | null;
  days: DayStat[];
};

const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const STATUS: Record<string, string> = { deep: "심화 완료", ok: "완료", late: "지각 완료", prog: "진행 중", miss: "미완료" };

/**
 * 회차 통계. 독해(해석) 시간은 해석을 시작해서 제출할 때까지 걸린 시간,
 * 분당 단어 수(WPM)는 지문 단어 수 ÷ 해석 시간(분).
 */
export async function cohortStats(c: Cohort) {
  const members = await sql<{ id: string; nickname: string; name: string; student_no: string }[]>`
    select e.id, e.nickname, s.name, s.student_no from enrollments e join students s on s.id = e.student_id
    where e.cohort_id = ${c.id} and e.status = 'approved' order by s.student_no`;
  const recs = await sql<DailyRecord[]>`select d.* from daily_records d join enrollments e on e.id = d.enrollment_id where e.cohort_id = ${c.id}`;
  const wcRows = await sql<{ day: number; word_count: number }[]>`select day, word_count from passages where set_id = ${c.set_id}`;
  const wc = new Map(wcRows.map((w) => [w.day, w.word_count]));
  const by = new Map(recs.map((r) => [`${r.enrollment_id}:${r.day}`, r]));
  const days = c.dates.map((d, i) => ({ day: i + 1, date: d, state: stateOfDay(c, i + 1) }));

  const students: StudentStat[] = members.map((m) => {
    const ds: DayStat[] = days.map(({ day, date, state }) => {
      const r = by.get(`${m.id}:${day}`);
      const cell = cellFor(r, state, readingSecs(wc.get(day) ?? 180));
      const tr = r?.translation_secs != null ? Number(r.translation_secs) : null;
      const words = wc.get(day) ?? null;
      const s = r?.suspicion as { level?: string } | null | undefined;
      return {
        day, date, state, status: STATUS[cell.cls] ?? "",
        trSecs: tr, wpm: tr && words && tr > 0 ? Math.round((words / (tr / 60)) * 10) / 10 : null,
        vocab: r?.vocab_score != null ? Number(r.vocab_score) : null,
        recSecs: r?.recording_secs != null ? Math.round(Number(r.recording_secs)) : null,
        suspicion: s?.level === "high" ? "높음" : s?.level === "watch" ? "확인" : "", flagged: cell.flag,
      };
    });
    const withWpm = ds.filter((d) => d.wpm !== null);
    const half = Math.ceil(withWpm.length / 2);
    return {
      enrollmentId: m.id, studentNo: m.student_no, name: m.name, nickname: m.nickname,
      done: ds.filter((d) => ["심화 완료", "완료", "지각 완료"].includes(d.status)).length,
      deep: ds.filter((d) => d.status === "심화 완료").length,
      late: ds.filter((d) => d.status === "지각 완료").length,
      missed: ds.filter((d) => d.status === "미완료").length,
      avgTrSecs: avg(ds.map((d) => d.trSecs)), avgWpm: avg(ds.map((d) => d.wpm)), avgVocab: avg(ds.map((d) => d.vocab)),
      flagged: ds.filter((d) => d.flagged).length,
      firstHalfWpm: withWpm.length >= 4 ? avg(withWpm.slice(0, half).map((d) => d.wpm)) : null,
      secondHalfWpm: withWpm.length >= 4 ? avg(withWpm.slice(half).map((d) => d.wpm)) : null,
      days: ds,
    };
  });

  // 날짜별 반 평균
  const daily = days.map(({ day, date, state }) => ({
    day, date, state,
    avgTrSecs: avg(students.map((s) => s.days[day - 1].trSecs)),
    avgWpm: avg(students.map((s) => s.days[day - 1].wpm)),
    doneRate: students.length ? students.filter((s) => ["심화 완료", "완료", "지각 완료"].includes(s.days[day - 1].status)).length / students.length : 0,
  }));
  return { students, daily };
}
