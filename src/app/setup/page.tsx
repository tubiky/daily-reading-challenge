import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function Setup() {
  const any = await sql`select 1 from teachers limit 1`;
  if (any[0]) redirect("/login?as=teacher");
  return (
    <main className="container narrow">
      <h1>처음 설정: 전체 관리자 만들기</h1>
      <p className="muted">사이트를 처음 열 때 한 번만 쓰는 화면이에요. Vercel에 넣은 설치 코드(SETUP_TOKEN)가 필요해요.</p>
      <SetupForm />
    </main>
  );
}
