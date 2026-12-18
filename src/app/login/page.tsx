import Link from "next/link";
import { sql } from "@/lib/db";
import LoginForms from "./LoginForms";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const { as } = await searchParams;
  const schools = await sql<{ id: string; name: string; city: string }[]>`
    select id, name, city from schools where active order by name`;
  return (
    <main className="container narrow">
      <h1>로그인</h1>
      <LoginForms schools={schools} initial={as === "teacher" ? "teacher" : "student"} />
      <p className="small muted">아직 계정이 없나요? <Link href="/signup">가입 신청</Link></p>
    </main>
  );
}
