import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { currentTeacher } from "@/lib/auth";
import { deleteFiles, saveFile } from "@/lib/storage";

export const runtime = "nodejs";
// Vercel은 요청 본문이 약 4.5MB를 넘으면 받지 않는다. 지문 1편(1~2분) mp3는 보통 1MB 안팎.
const MAX = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac",
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/webm": "webm", "audio/ogg": "ogg",
};

/** 지문 음성 파일 올리기 (전체 관리자만). 올리면 AI 음성 대신 이 파일을 재생한다. */
export async function POST(req: Request) {
  const t = await currentTeacher();
  if (!t || t.status !== "approved" || t.role !== "super") return NextResponse.json({ error: "전체 관리자만 음성을 바꿀 수 있어요." }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  const setId = String(form.get("set") ?? "");
  const day = Number(form.get("day"));
  if (!(file instanceof Blob) || !file.size) return NextResponse.json({ error: "음성 파일이 없어요." }, { status: 400 });
  // 컴퓨터에 따라 파일 종류 표시가 다르게 붙기도 해서(m4a가 video/mp4 등) 확장자로도 확인한다
  const byName = file instanceof File ? file.name.split(".").pop()?.toLowerCase() ?? "" : "";
  const ext = TYPES[file.type] ?? (["mp3", "m4a", "wav", "aac"].includes(byName) ? byName : undefined);
  if (!ext) return NextResponse.json({ error: "mp3·m4a·wav 음성 파일만 올릴 수 있어요." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "파일이 너무 커요 (4MB 이하). mp3로 바꾸면 보통 1MB 안팎이에요." }, { status: 400 });
  const [p] = await sql<{ id: string; audio_path: string | null }[]>`select id, audio_path from passages where set_id = ${setId} and day = ${day}`;
  if (!p) return NextResponse.json({ error: "지문을 찾을 수 없어요." }, { status: 404 });

  const path = `audio/${setId}/${String(day).padStart(2, "0")}-${randomUUID().slice(0, 8)}.${ext}`;
  await saveFile(path, Buffer.from(await file.arrayBuffer()), file.type || "audio/mpeg");
  await sql`update passages set audio_path = ${path}, updated_at = now() where id = ${p.id}`;
  if (p.audio_path && !p.audio_path.startsWith("/")) { try { await deleteFiles([p.audio_path]); } catch { /* 이전 파일이 없으면 무시 */ } }
  revalidatePath("/admin/passages");
  return NextResponse.json({ ok: true, url: `/api/file?p=${encodeURIComponent(path)}` });
}
