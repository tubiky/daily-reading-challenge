"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { ensureRecord, getCohort, getPassage, getRecord, getVocab, stateOfDay, type VocabAnswers } from "@/lib/data";
import { judge, type TypingStats } from "@/lib/suspicion";
import { kstToday } from "@/lib/time";

type Ctx = { enrollmentId: string; day: number };

/** 이 학생의 승인된 참여 기록인지, 그 날 지문이 열려 있는지 확인 */
async function guard({ enrollmentId, day }: Ctx) {
  const st = await requireStudent();
  const [e] = await sql`select id, cohort_id from enrollments where id = ${enrollmentId} and student_id = ${st.id} and status = 'approved'`;
  if (!e) throw new Error("참여 정보를 찾을 수 없어요.");
  const c = await getCohort(e.cohort_id);
  if (!c) throw new Error("챌린지를 찾을 수 없어요.");
  const state = stateOfDay(c, day);
  if (state === "locked") throw new Error("아직 열리지 않은 지문이에요.");
  if (state === "closed") throw new Error("마감된 지문이에요.");
  const passage = await getPassage(c.set_id, day);
  if (!passage) throw new Error("지문을 찾을 수 없어요.");
  const rec = await ensureRecord(enrollmentId, day);
  return { st, c, passage, rec };
}

/** 1~3단계를 모두 마치면 완료 처리, 공개일보다 늦으면 지각 */
async function maybeComplete(enrollmentId: string, day: number, releaseDate: string) {
  const r = await getRecord(enrollmentId, day);
  if (!r || r.completed_at) return;
  if (r.listen_done_at && r.read_done_at && r.translation_submitted_at) {
    const late = kstToday() > releaseDate;
    await sql`update daily_records set completed_at = now(), late = ${late}, updated_at = now() where id = ${r.id}`;
  }
}

export async function markListened(ctx: Ctx) {
  const { rec } = await guard(ctx);
  await sql`update daily_records set listen_plays = listen_plays + 1,
            listen_done_at = coalesce(listen_done_at, now()), updated_at = now() where id = ${rec.id}`;
  revalidatePath(`/app/day/${ctx.day}`);
  return { ok: true };
}

export async function startTranslation(ctx: Ctx) {
  const { rec } = await guard(ctx);
  if (!rec.read_done_at) return { ok: false };
  await sql`update daily_records set translation_started_at = coalesce(translation_started_at, now()), updated_at = now() where id = ${rec.id}`;
  return { ok: true };
}

export async function submitTranslation(ctx: Ctx, text: string, stats: TypingStats) {
  const { rec, c } = await guard(ctx);
  if (!rec.read_done_at) return { error: "앞 단계를 먼저 마쳐 주세요." };
  if (rec.translation_submitted_at) return { error: "이미 제출했어요." };
  const clean = text.trim();
  if (clean.length < 30) return { error: "해석을 조금 더 써 주세요. (30자 이상)" };
  const suspicion = judge(stats, clean.length);
  const started = rec.translation_started_at ? new Date(rec.translation_started_at).getTime() : Date.now();
  const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
  await sql`update daily_records set translation = ${clean}, translation_submitted_at = now(),
            translation_started_at = coalesce(translation_started_at, now()),
            translation_secs = ${secs}, typing_stats = ${sql.json(stats)}, suspicion = ${sql.json(suspicion)},
            updated_at = now() where id = ${rec.id}`;
  await maybeComplete(ctx.enrollmentId, ctx.day, c.dates[ctx.day - 1]);
  revalidatePath(`/app/day/${ctx.day}`);
  revalidatePath("/app");
  return { ok: true };
}

export async function submitVocab(ctx: Ctx, spelling: Record<string, string>, examples: Record<string, string>) {
  const { rec, passage } = await guard(ctx);
  if (!rec.translation_submitted_at) return { error: "해석을 먼저 제출해 주세요." };
  if (rec.vocab_done_at) return { error: "이미 제출했어요." };
  const vocab = await getVocab(passage.id);
  const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
  const answers: VocabAnswers = {
    spelling: vocab.map((v) => ({ vocabId: v.id, answer: (spelling[v.id] ?? "").trim(), correct: norm(spelling[v.id] ?? "") === norm(v.word) })),
    examples: vocab.map((v) => ({ vocabId: v.id, answer: (examples[v.id] ?? "").trim() })),
  };
  if (answers.examples.some((x) => x.answer.length < 3)) return { error: "예문 해석을 모두 써 주세요." };
  const score = answers.spelling.filter((x) => x.correct).length;
  await sql`update daily_records set vocab_answers = ${sql.json(answers)}, vocab_score = ${score}, vocab_done_at = now(), updated_at = now()
            where id = ${rec.id}`;
  revalidatePath(`/app/day/${ctx.day}`);
  revalidatePath("/app");
  return { ok: true, score };
}

/** 녹음 제출 후 호출 (파일은 /api/recording 으로 먼저 올림) */
export async function completeRead(ctx: Ctx) {
  const { rec, c } = await guard(ctx);
  if (!rec.recording_path) return { error: "녹음 파일이 아직 올라가지 않았어요." };
  await sql`update daily_records set read_done_at = coalesce(read_done_at, now()), updated_at = now() where id = ${rec.id}`;
  await maybeComplete(ctx.enrollmentId, ctx.day, c.dates[ctx.day - 1]);
  revalidatePath(`/app/day/${ctx.day}`);
  return { ok: true };
}

export async function joinCohort(_: unknown, f: FormData) {
  const st = await requireStudent();
  const cohortId = String(f.get("cohort_id") ?? "");
  const nickname = String(f.get("nickname") ?? "").trim();
  if (nickname.length < 2 || nickname.length > 12) return { error: "별명은 2~12자로 정해 주세요." };
  if (nickname === st.name || nickname.includes(st.student_no)) return { error: "별명에는 실명이나 학번을 쓸 수 없어요." };
  const [c] = await sql`select id from cohorts where id = ${cohortId} and school_id = ${st.school_id} and signup_open`;
  if (!c) return { error: "지금은 이 챌린지에 참여 신청을 받지 않아요." };
  const [dup] = await sql`select 1 from enrollments where cohort_id = ${cohortId} and (nickname = ${nickname} or student_id = ${st.id})`;
  if (dup) return { error: "이미 신청했거나 같은 별명이 있어요." };
  await sql`insert into enrollments (cohort_id, student_id, nickname) values (${cohortId}, ${st.id}, ${nickname})`;
  revalidatePath("/app");
  return { ok: "참여 신청을 보냈어요. 선생님이 승인하면 시작할 수 있어요." };
}
