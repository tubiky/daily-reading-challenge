import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { readFile } from "@/lib/storage";
import { RESOURCES, defaultUrl } from "@/lib/resources";

export const runtime = "nodejs";

/** 자료실 파일 내려받기 (교사 가입 안내에서도 받도록 로그인 없이 공개: 학교 이름 등이 비어 있는 서식이라서) */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const res = RESOURCES.find((r) => r.key === key);
  if (!res) return NextResponse.json({ error: "없는 자료예요." }, { status: 404 });
  const [row] = await sql<{ path: string; file_name: string }[]>`select path, file_name from site_files where key = ${key}`;
  if (row) {
    const f = await readFile(row.path);
    if (f) {
      return new Response(new Uint8Array(f.data), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="plan.${res.ext}"; filename*=UTF-8''${encodeURIComponent(row.file_name)}`,
          "Cache-Control": "no-store",
        },
      });
    }
  }
  return NextResponse.redirect(new URL(defaultUrl(res.defaultName), req.url), 302);
}

/** 전체 관리자가 새 파일로 바꾸기 */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { currentTeacher } = await import("@/lib/auth");
  const { saveFile, deleteFiles } = await import("@/lib/storage");
  const { revalidatePath } = await import("next/cache");
  const t = await currentTeacher();
  if (!t || t.status !== "approved" || t.role !== "super") return NextResponse.json({ error: "전체 관리자만 바꿀 수 있어요." }, { status: 403 });
  const { key } = await params;
  const res = RESOURCES.find((r) => r.key === key);
  if (!res) return NextResponse.json({ error: "없는 자료예요." }, { status: 404 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "파일이 없어요." }, { status: 400 });
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "4MB 이하 파일만 올릴 수 있어요." }, { status: 400 });
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext !== res.ext) return NextResponse.json({ error: `.${res.ext} 파일을 올려 주세요.` }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  // .hwp는 OLE 문서(D0 CF 11 E0), .hwpx는 zip(PK)으로 시작해야 한다
  const ok = res.ext === "hwp" ? buf.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) : buf.subarray(0, 2).toString() === "PK";
  if (!ok) return NextResponse.json({ error: "한글 파일이 아닌 것 같아요. 한글에서 저장한 파일인지 확인해 주세요." }, { status: 400 });
  const name = file.name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 100);
  const path = `resources/${key}-${Date.now()}.${res.ext}`;
  await saveFile(path, buf, "application/octet-stream");
  const [old] = await sql<{ path: string }[]>`select path from site_files where key = ${key}`;
  await sql`insert into site_files (key, path, file_name, size) values (${key}, ${path}, ${name}, ${buf.length})
    on conflict (key) do update set path = excluded.path, file_name = excluded.file_name, size = excluded.size, updated_at = now()`;
  if (old) { try { await deleteFiles([old.path]); } catch { /* 이전 파일이 없으면 무시 */ } }
  revalidatePath("/admin/resources");
  return NextResponse.json({ ok: true });
}
