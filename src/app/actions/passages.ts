"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { countWords, findForms } from "@/lib/forms";
import { deleteFiles } from "@/lib/storage";

export type VocabInput = {
  word: string; pos: string; meaning: string; example: string; example_ko: string;
  manualForms?: string[] | null; // 직접 지정한 굵게 표시 형태 (없으면 자동)
};
type Result = { ok: true; message: string } | { ok: false; error: string };

const t = (x: unknown, max: number) => String(x ?? "").trim().slice(0, max);

/** 지문에 실제로 있는 형태만 남긴다 (대소문자 무시, 단어 경계 기준) */
function keepPresent(forms: string[], body: string) {
  const out = new Set<string>();
  for (const f of forms.map((x) => x.trim()).filter(Boolean)) {
    const m = body.match(new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"));
    if (m) out.add(m[0]);
  }
  return [...out].sort();
}

export async function savePassage(input: {
  setId: string; day: number; title: string; field: string; body: string; teacherNote: string; vocab: VocabInput[];
}): Promise<Result> {
  await requireSuper();
  const [p] = await sql<{ id: string }[]>`select id from passages where set_id = ${input.setId} and day = ${Number(input.day)}`;
  if (!p) return { ok: false, error: "지문을 찾을 수 없어요." };
  const title = t(input.title, 200), field = t(input.field, 60), teacherNote = t(input.teacherNote, 5000);
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim().slice(0, 8000);
  if (!title || !body) return { ok: false, error: "제목과 지문을 입력해 주세요." };
  const vocab = (input.vocab ?? []).map((v) => ({
    word: t(v.word, 60), pos: t(v.pos, 10), meaning: t(v.meaning, 200), example: t(v.example, 400), example_ko: t(v.example_ko, 400),
    manual: Array.isArray(v.manualForms) && v.manualForms.length ? v.manualForms : null,
  }));
  if (vocab.length !== 10 || vocab.some((v) => !v.word || !v.meaning)) return { ok: false, error: "고급 어휘 10개 모두 단어와 뜻을 입력해 주세요." };
  const dup = vocab.map((v) => v.word.toLowerCase()).find((w, i, a) => a.indexOf(w) !== i);
  if (dup) return { ok: false, error: `‘${dup}’가 두 번 들어 있어요.` };

  const rows = vocab.map((v) => {
    const forms = v.manual ? keepPresent(v.manual, body) : findForms(v.word, body);
    return { ...v, forms, manual: !!v.manual && forms.length > 0 };
  });
  await sql.begin(async (tx) => {
    await tx`update passages set title = ${title}, field = ${field}, body = ${body}, word_count = ${countWords(body)},
      teacher_note = ${teacherNote}, updated_at = now() where id = ${p.id}`;
    for (const [i, v] of rows.entries()) {
      await tx`insert into vocab (passage_id, ord, word, pos, meaning, example, example_ko, forms, forms_manual)
        values (${p.id}, ${i + 1}, ${v.word}, ${v.pos}, ${v.meaning}, ${v.example}, ${v.example_ko}, ${v.forms}, ${v.manual})
        on conflict (passage_id, ord) do update set word = excluded.word, pos = excluded.pos, meaning = excluded.meaning,
          example = excluded.example, example_ko = excluded.example_ko, forms = excluded.forms, forms_manual = excluded.forms_manual`;
    }
  });
  revalidatePath("/admin/passages");
  const missing = rows.filter((r) => !r.forms.length).map((r) => r.word);
  return { ok: true, message: "저장했어요." + (missing.length ? ` 지문에서 못 찾은 단어: ${missing.join(", ")} (굵게 표시되지 않아요)` : "") };
}

/** 올린 음성 대신 사이트에 들어 있는 AI 음성을 쓰도록 되돌린다 */
export async function resetPassageAudio(setId: string, day: number): Promise<Result> {
  await requireSuper();
  const [p] = await sql<{ id: string; audio_path: string | null }[]>`select id, audio_path from passages where set_id = ${setId} and day = ${Number(day)}`;
  if (!p) return { ok: false, error: "지문을 찾을 수 없어요." };
  if (p.audio_path && !p.audio_path.startsWith("/")) { try { await deleteFiles([p.audio_path]); } catch { /* 파일이 이미 없으면 무시 */ } }
  await sql`update passages set audio_path = null, updated_at = now() where id = ${p.id}`;
  revalidatePath("/admin/passages");
  return { ok: true, message: "AI 음성으로 되돌렸어요." };
}

export type ImportRow = { set: string; day: number; ord: number; word: string; pos: string; meaning: string; example: string; example_ko: string };
export type ImportPreview = {
  ok: true; passages: number; words: number; changed: number;
  changes: { set: string; day: number; ord: number; before: string; after: string }[];
  missing: { set: string; day: number; word: string }[];
  errors: string[];
} | { ok: false; error: string };

/**
 * 어휘 엑셀 일괄 등록. apply=false면 바뀌는 내용만 미리 보여 주고, apply=true면 저장한다.
 * 엑셀에 있는 지문(세트·일차)만 바꾸고, 각 지문은 번호 1~10이 모두 있어야 한다.
 */
export async function importVocab(rowsIn: ImportRow[], apply: boolean): Promise<ImportPreview> {
  await requireSuper();
  if (!Array.isArray(rowsIn) || !rowsIn.length) return { ok: false, error: "엑셀에서 단어를 찾지 못했어요." };
  if (rowsIn.length > 2000) return { ok: false, error: "한 번에 2,000개까지 등록할 수 있어요." };
  const passages = await sql<{ id: string; set_id: string; day: number; body: string }[]>`select id, set_id, day, body from passages`;
  const byKey = new Map(passages.map((p) => [`${p.set_id}#${p.day}`, p]));
  const errors: string[] = [];
  const groups = new Map<string, ImportRow[]>();
  for (const r of rowsIn) {
    const key = `${r.set}#${Number(r.day)}`;
    if (!byKey.has(key)) { errors.push(`${r.set} ${r.day}일차: 그런 지문이 없어요.`); continue; }
    if (!(Number(r.ord) >= 1 && Number(r.ord) <= 10)) { errors.push(`${r.set} ${r.day}일차: 번호는 1~10이어야 해요 (${r.ord}).`); continue; }
    if (!t(r.word, 60) || !t(r.meaning, 200)) { errors.push(`${r.set} ${r.day}일차 ${r.ord}번: 단어와 뜻이 필요해요.`); continue; }
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const [key, rs] of groups) {
    const ords = new Set(rs.map((r) => Number(r.ord)));
    if (ords.size !== 10 || rs.length !== 10) { errors.push(`${key.replace("#", " ")}일차: 번호 1~10이 한 번씩 있어야 해요 (지금 ${rs.length}줄).`); groups.delete(key); }
  }
  const current = await sql<{ set_id: string; day: number; ord: number; word: string; meaning: string; example: string; example_ko: string; pos: string }[]>`
    select p.set_id, p.day, v.ord, v.word, v.meaning, v.example, v.example_ko, v.pos from vocab v join passages p on p.id = v.passage_id`;
  const cur = new Map(current.map((c) => [`${c.set_id}#${c.day}#${c.ord}`, c]));
  const changes: { set: string; day: number; ord: number; before: string; after: string }[] = [];
  const missing: { set: string; day: number; word: string }[] = [];
  let changed = 0;
  const changedKeys = new Set<string>();
  for (const [key, rs] of groups) {
    const p = byKey.get(key)!;
    for (const r of rs) {
      const c = cur.get(`${key}#${Number(r.ord)}`);
      const same = c && c.word === t(r.word, 60) && c.meaning === t(r.meaning, 200) && c.example === t(r.example, 400) && c.example_ko === t(r.example_ko, 400) && c.pos === t(r.pos, 10);
      if (!same) { changed++; changedKeys.add(`${key}#${Number(r.ord)}`); if (changes.length < 200) changes.push({ set: p.set_id, day: p.day, ord: Number(r.ord), before: c ? `${c.word} — ${c.meaning}` : "(없음)", after: `${t(r.word, 60)} — ${t(r.meaning, 200)}` }); }
      if (!findForms(t(r.word, 60), p.body).length) missing.push({ set: p.set_id, day: p.day, word: t(r.word, 60) });
    }
  }
  if (apply) {
    if (errors.length) return { ok: false, error: "엑셀에 고칠 부분이 있어서 저장하지 않았어요. 미리 보기의 오류를 먼저 고쳐 주세요." };
    await sql.begin(async (tx) => {
      for (const [key, rs] of groups) {
        const p = byKey.get(key)!;
        for (const r of rs) {
          if (!changedKeys.has(`${key}#${Number(r.ord)}`)) continue; // 그대로인 단어는 손대지 않음 (직접 지정한 굵게 표시 유지)
          const word = t(r.word, 60);
          await tx`insert into vocab (passage_id, ord, word, pos, meaning, example, example_ko, forms, forms_manual)
            values (${p.id}, ${Number(r.ord)}, ${word}, ${t(r.pos, 10)}, ${t(r.meaning, 200)}, ${t(r.example, 400)}, ${t(r.example_ko, 400)}, ${findForms(word, p.body)}, false)
            on conflict (passage_id, ord) do update set word = excluded.word, pos = excluded.pos, meaning = excluded.meaning,
              example = excluded.example, example_ko = excluded.example_ko, forms = excluded.forms, forms_manual = false`;
        }
      }
    });
    revalidatePath("/admin/passages");
  }
  return { ok: true, passages: groups.size, words: [...groups.values()].reduce((a, b) => a + b.length, 0), changed, changes, missing, errors: errors.slice(0, 100) };
}
