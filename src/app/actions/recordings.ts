"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireCohortAccess } from "@/lib/admin";
import { deleteFiles } from "@/lib/storage";

/** zip 내려받기가 끝나면 기록 (이 기록이 있어야 서버 녹음을 지울 수 있다) */
export async function markRecordingsDownloaded(cohortId: string, listedAt: string) {
  const { c } = await requireCohortAccess(cohortId);
  // 목록을 받은 시각 기준 (그 뒤에 올라온 녹음은 zip에 없으므로 지우지 않게)
  const at = Number.isNaN(Date.parse(listedAt)) ? new Date() : new Date(Math.min(Date.parse(listedAt), Date.now()));
  await sql`update cohorts set recordings_downloaded_at = ${at} where id = ${c.id}`;
  revalidatePath(`/admin/cohorts/${c.id}`);
}

/** 내려받아 보관한 뒤 서버의 녹음 파일을 지운다. 회차 이름을 그대로 입력해야 실행된다. */
export async function deleteCohortRecordings(cohortId: string, typedTitle: string): Promise<{ ok: boolean; message: string }> {
  const { c } = await requireCohortAccess(cohortId);
  const [row] = await sql<{ recordings_downloaded_at: Date | null }[]>`select recordings_downloaded_at from cohorts where id = ${c.id}`;
  if (!row?.recordings_downloaded_at) return { ok: false, message: "먼저 녹음을 zip으로 내려받아 보관해 주세요." };
  if (typedTitle.trim() !== c.title.trim()) return { ok: false, message: "회차 이름이 일치하지 않아요." };
  const recs = await sql<{ id: string; recording_path: string; recording_at: Date | null }[]>`
    select d.id, d.recording_path, d.recording_at from daily_records d join enrollments e on e.id = d.enrollment_id
    where e.cohort_id = ${c.id} and d.recording_path is not null`;
  // 내려받은 뒤에 새로 올라온 녹음은 남겨 둔다
  const safe = recs.filter((r) => !r.recording_at || new Date(r.recording_at) <= new Date(row.recordings_downloaded_at!));
  const kept = recs.length - safe.length;
  if (!safe.length) return { ok: false, message: kept ? `내려받은 뒤 새 녹음이 ${kept}개 생겼어요. 다시 내려받은 뒤 지워 주세요.` : "지울 녹음이 없어요." };
  const n = await deleteFiles(safe.map((r) => r.recording_path));
  await sql`update daily_records set recording_path = null where id = any(${safe.map((r) => r.id)}::uuid[])`;
  await sql`update cohorts set recordings_deleted_at = now() where id = ${c.id}`;
  revalidatePath(`/admin/cohorts/${c.id}`, "layout");
  return { ok: true, message: `서버에서 녹음 ${n}개를 지웠어요.` + (kept ? ` (내려받은 뒤 올라온 ${kept}개는 남겨 두었어요)` : "") };
}
