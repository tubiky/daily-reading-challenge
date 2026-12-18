"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { deleteFiles } from "@/lib/storage";

/** 바꿔 올린 파일을 지우고 기본 서식으로 되돌린다 */
export async function resetResource(key: string) {
  await requireSuper();
  const [row] = await sql<{ path: string }[]>`delete from site_files where key = ${key} returning path`;
  if (row) { try { await deleteFiles([row.path]); } catch { /* 무시 */ } }
  revalidatePath("/admin/resources");
}
