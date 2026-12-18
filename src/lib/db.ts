import postgres from "postgres";

declare global {
  var __drcSql: ReturnType<typeof postgres> | undefined;
}

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL 환경 변수가 설정되지 않았습니다.");
  return postgres(url, {
    // Supabase 연결 풀(트랜잭션 모드)과 Vercel 서버리스 환경에서 안전하게 쓰기 위한 설정
    prepare: false,
    max: process.env.NODE_ENV === "production" ? 3 : 5,
    idle_timeout: 20,
    ssl: url.includes("localhost") || url.includes("/tmp") || url.includes("127.0.0.1") ? false : "require",
  });
}

export const sql: ReturnType<typeof postgres> = globalThis.__drcSql ?? createClient();
if (process.env.NODE_ENV !== "production") globalThis.__drcSql = sql;
