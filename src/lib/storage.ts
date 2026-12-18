import "server-only";
import { promises as fs } from "fs";
import path from "path";

/**
 * 파일 저장소.
 * - SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 있으면 Supabase Storage(비공개 버킷)에 저장
 * - 없으면 개발용으로 프로젝트의 .uploads 폴더에 저장
 */
const BUCKET = process.env.SUPABASE_BUCKET || "drc-files";
const LOCAL_DIR = path.join(process.cwd(), ".uploads");

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

function safe(p: string) {
  if (p.includes("..") || p.startsWith("/")) throw new Error("잘못된 파일 경로");
  return p;
}

export async function saveFile(p: string, data: Buffer, contentType: string) {
  safe(p);
  const sb = supabase();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${p}`, {
      method: "POST",
      headers: {
        ...authHeaders(sb.key),
        "Content-Type": contentType,
        "x-upsert": "true",
      },
      body: new Uint8Array(data),
    });
    if (!res.ok) throw new Error(`파일 저장 실패: ${res.status} ${await res.text()}`);
    return;
  }
  const full = path.join(LOCAL_DIR, p);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data);
}

export async function readFile(p: string): Promise<{ data: Buffer; contentType: string } | null> {
  safe(p);
  const sb = supabase();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${p}`, {
      headers: authHeaders(sb.key),
    });
    if (!res.ok) return null;
    return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") || "application/octet-stream" };
  }
  try {
    const data = await fs.readFile(path.join(LOCAL_DIR, p));
    const ext = path.extname(p).toLowerCase();
    const type = ext === ".mp3" ? "audio/mpeg" : ext === ".webm" ? "audio/webm" : ext === ".mp4" || ext === ".m4a" ? "audio/mp4" : ext === ".ogg" ? "audio/ogg" : "application/octet-stream";
    return { data, contentType: type };
  } catch {
    return null;
  }
}

/** 여러 파일 지우기 (Supabase는 한 번에 최대 1000개라 나눠서 보낸다). 지운 개수를 돌려준다. */
export async function deleteFiles(paths: string[]): Promise<number> {
  paths.forEach(safe);
  const sb = supabase();
  let n = 0;
  for (let i = 0; i < paths.length; i += 500) {
    const chunk = paths.slice(i, i + 500);
    if (sb) {
      const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}`, {
        method: "DELETE",
        headers: { ...authHeaders(sb.key), "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: chunk }),
      });
      if (!res.ok) throw new Error(`파일 삭제 실패: ${res.status} ${await res.text()}`);
      n += ((await res.json()) as unknown[]).length;
    } else {
      for (const p of chunk) { try { await fs.unlink(path.join(LOCAL_DIR, p)); n++; } catch { /* 이미 없음 */ } }
    }
  }
  return n;
}

// 새 형식 비밀 키(sb_secret_…)는 JWT가 아니라서 apikey 헤더로만 보내야 하고,
// 예전 service_role 키(JWT)는 Authorization 헤더에도 함께 보낸다.
function authHeaders(key: string): Record<string, string> {
  return key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
}
