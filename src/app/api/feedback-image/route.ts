import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { currentTeacher } from "@/lib/auth";
import { saveFile } from "@/lib/storage";

export const runtime = "nodejs";
const MAX = 4 * 1024 * 1024; // 브라우저에서 긴 변 1600px로 줄여서 보내므로 보통 0.5MB 안팎
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** 피드백 이미지 업로드 (승인된 교사만). 돌려준 주소를 피드백 글 안에 넣는다. */
export async function POST(req: Request) {
  const t = await currentTeacher();
  if (!t || t.status !== "approved") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof Blob) || !file.size) return NextResponse.json({ error: "이미지가 없어요." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "JPG·PNG·WEBP 이미지만 올릴 수 있어요." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "이미지가 너무 커요 (4MB 이하)." }, { status: 400 });
  const p = `feedback/${randomUUID()}.${ext}`;
  await saveFile(p, Buffer.from(await file.arrayBuffer()), file.type);
  return NextResponse.json({ url: `/api/file?p=${encodeURIComponent(p)}` });
}
