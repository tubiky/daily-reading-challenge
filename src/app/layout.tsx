import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getSession } from "@/lib/auth";
import { unreadCount } from "@/lib/feedback";

export const metadata: Metadata = {
  title: "1일 1 영어 독해 챌린지",
  description: "방학 동안 매일 영어 지문 하나를 듣고, 읽고, 직접 해석하는 챌린지",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const unread = s?.kind === "student" ? await unreadCount(s.id) : 0;
  return (
    <html lang="ko">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">1일 1 영어 독해</Link>
          <nav>
            <Link href="/guide">참여 안내</Link>
            {s?.kind === "student" && (
              <>
                <Link href="/app">오늘의 과제</Link>
                <Link href="/app/dashboard">대시보드</Link>
                <Link href="/app/records">내 기록</Link>
                <Link href="/app/feedback">피드백{unread > 0 && <span className="nav-badge" aria-label={`새 피드백 ${unread}개`}>{unread}</span>}</Link>
              </>
            )}
            {s?.kind === "teacher" && <Link href="/admin">관리자</Link>}
            {/* 로그아웃은 미리 불러오기(prefetch)로 실행되지 않도록 일반 링크로 둔다 */}
            {s ? <a href="/logout">로그아웃</a> : <Link href="/login">로그인</Link>}
          </nav>
        </header>
        {children}
        <footer className="footer">충북 고등학교 1일 1 영어 독해 챌린지</footer>
      </body>
    </html>
  );
}
