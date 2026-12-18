import Link from "next/link";
import { currentTeacher } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await currentTeacher();
  const approved = t?.status === "approved";
  return (
    <>
      {approved && (
        <div style={{ background: "#fff", borderBottom: "1px solid var(--line)" }}>
          <nav className="container row" style={{ paddingTop: 10, paddingBottom: 10, gap: 16, fontSize: ".95rem" }}>
            <Link href="/admin">오늘 현황</Link>
            <Link href="/admin/cohorts">회차 관리</Link>
            <Link href="/admin/approvals">가입 승인</Link>
            <Link href="/admin/passages">지문·어휘</Link>
            <Link href="/admin/resources">자료실</Link>
            {t?.role === "super" && <Link href="/admin/schools">학교 목록</Link>}
            <span className="spacer" />
            <span className="small muted">{t?.school_name} · {t?.name} {t?.role === "super" ? "(전체 관리자)" : "(학교 관리자)"}</span>
          </nav>
        </div>
      )}
      {children}
    </>
  );
}
