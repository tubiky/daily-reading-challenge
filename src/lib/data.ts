import "server-only";
import { sql } from "./db";
import { dayState, deadlineFor, kstToday, type DayState } from "./time";

export type Vocab = {
  id: string; ord: number; word: string; pos: string; meaning: string;
  example: string; example_ko: string; forms: string[]; forms_manual?: boolean;
};
export type Passage = {
  id: string; set_id: string; day: number; title: string; field: string;
  body: string; word_count: number; audio_path: string | null; teacher_note?: string;
};
export type Cohort = {
  id: string; school_id: string; set_id: string; title: string; signup_open: boolean;
  dates: string[]; set_label: string; school_name: string;
};
export type Enrollment = {
  id: string; cohort_id: string; student_id: string; nickname: string; status: string;
};
export type DailyRecord = {
  id: string; enrollment_id: string; day: number;
  listen_plays: number; listen_done_at: string | null;
  recording_path: string | null; recording_secs: number | null; read_done_at: string | null;
  translation: string | null; translation_started_at: string | null; translation_submitted_at: string | null;
  translation_secs: number | null; typing_stats: unknown; suspicion: unknown;
  vocab_answers: VocabAnswers | null; vocab_score: number | null; vocab_done_at: string | null;
  completed_at: string | null; late: boolean;
};
export type VocabAnswers = {
  spelling: { vocabId: string; answer: string; correct: boolean }[];
  examples: { vocabId: string; answer: string }[];
};

function isoDates(d: unknown): string[] {
  return (d as (string | Date)[]).map((x) => (typeof x === "string" ? x : x.toISOString().slice(0, 10)));
}

export async function getCohort(id: string): Promise<Cohort | null> {
  const r = await sql`
    select c.id, c.school_id, c.set_id, c.title, c.signup_open, c.dates, ps.label as set_label, sc.name as school_name
    from cohorts c join passage_sets ps on ps.id = c.set_id join schools sc on sc.id = c.school_id
    where c.id = ${id}`;
  if (!r[0]) return null;
  return { ...(r[0] as unknown as Cohort), dates: isoDates(r[0].dates) };
}

export async function cohortsForSchool(schoolId: string): Promise<Cohort[]> {
  const r = await sql`
    select c.id, c.school_id, c.set_id, c.title, c.signup_open, c.dates, ps.label as set_label, sc.name as school_name
    from cohorts c join passage_sets ps on ps.id = c.set_id join schools sc on sc.id = c.school_id
    where c.school_id = ${schoolId} order by c.created_at desc`;
  return r.map((x) => ({ ...(x as unknown as Cohort), dates: isoDates(x.dates) }));
}

export async function allCohorts(): Promise<Cohort[]> {
  const r = await sql`
    select c.id, c.school_id, c.set_id, c.title, c.signup_open, c.dates, ps.label as set_label, sc.name as school_name
    from cohorts c join passage_sets ps on ps.id = c.set_id join schools sc on sc.id = c.school_id
    order by c.created_at desc`;
  return r.map((x) => ({ ...(x as unknown as Cohort), dates: isoDates(x.dates) }));
}

export async function getPassage(setId: string, day: number): Promise<Passage | null> {
  const r = await sql<Passage[]>`select * from passages where set_id = ${setId} and day = ${day}`;
  return r[0] ?? null;
}

export async function getVocab(passageId: string): Promise<Vocab[]> {
  return sql<Vocab[]>`select id, ord, word, pos, meaning, example, example_ko, forms, forms_manual from vocab where passage_id = ${passageId} order by ord`;
}

export async function studentEnrollments(studentId: string) {
  const r = await sql`
    select e.id, e.cohort_id, e.student_id, e.nickname, e.status, c.title, c.dates, c.set_id, ps.label as set_label
    from enrollments e join cohorts c on c.id = e.cohort_id join passage_sets ps on ps.id = c.set_id
    where e.student_id = ${studentId} order by e.created_at desc`;
  return r.map((x) => ({ ...x, dates: isoDates(x.dates) })) as unknown as (Enrollment & {
    title: string; dates: string[]; set_id: string; set_label: string;
  })[];
}

export async function getRecords(enrollmentId: string): Promise<DailyRecord[]> {
  return sql<DailyRecord[]>`select * from daily_records where enrollment_id = ${enrollmentId} order by day`;
}

export async function getRecord(enrollmentId: string, day: number): Promise<DailyRecord | null> {
  const r = await sql<DailyRecord[]>`select * from daily_records where enrollment_id = ${enrollmentId} and day = ${day}`;
  return r[0] ?? null;
}

export async function ensureRecord(enrollmentId: string, day: number): Promise<DailyRecord> {
  const r = await sql<DailyRecord[]>`
    insert into daily_records (enrollment_id, day) values (${enrollmentId}, ${day})
    on conflict (enrollment_id, day) do update set updated_at = now()
    returning *`;
  return r[0];
}

export function stateOfDay(c: { dates: string[] }, day: number, today = kstToday()): DayState {
  const i = day - 1;
  if (!c.dates[i]) return "locked";
  return dayState(c.dates[i], deadlineFor(c.dates, i), today);
}

export type StepState = { listen: boolean; read: boolean; translate: boolean; vocab: boolean };
export function steps(r: DailyRecord | null | undefined): StepState {
  return {
    listen: !!r?.listen_done_at,
    read: !!r?.read_done_at,
    translate: !!r?.translation_submitted_at,
    vocab: !!r?.vocab_done_at,
  };
}

/** 연속 참여 일수: 가장 최근 운영일부터 거꾸로 완료한 날 수 */
export function streak(dates: string[], records: DailyRecord[], today = kstToday()) {
  const done = new Set(records.filter((r) => r.completed_at).map((r) => r.day));
  let n = 0;
  for (let i = dates.length - 1; i >= 0; i--) {
    if (dates[i] > today) continue;
    if (done.has(i + 1)) n++;
    else if (dates[i] === today) continue; // 오늘은 아직 안 했어도 끊지 않음
    else break;
  }
  return n;
}
