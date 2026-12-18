import Link from "next/link";
import { getSession } from "@/lib/auth";

export default async function Home() {
  const s = await getSession();
  return (
    <main className="container">
      <div className="card">
        <h1>1일 1 영어 독해 챌린지</h1>
        <p>방학 동안 평일마다 영어 지문 하나를 <b>듣고</b>, <b>소리 내어 읽고</b>, <b>직접 해석하고</b>, <b>고급 어휘</b>를 익혀요.</p>
        <p className="muted">하루 20~30분이면 충분해요. 같은 기간에 참여하는 친구들과 함께 방학 내내 꾸준히 해내는 것이 목표예요.</p>
        <div className="row" style={{ marginTop: 16 }}>
          {s?.kind === "student" ? (
            <Link className="btn" href="/app">오늘의 과제로 가기</Link>
          ) : s?.kind === "teacher" ? (
            <Link className="btn" href="/admin">관리자 화면으로 가기</Link>
          ) : (
            <>
              <Link className="btn" href="/login">로그인</Link>
              <Link className="btn secondary" href="/signup">가입 신청</Link>
            </>
          )}
          <Link className="btn secondary" href="/guide">참여 안내 보기</Link>
        </div>
      </div>
      <div className="grid2">
        {[
          ["1. 듣기", "지문 음성을 끝까지 들어요."],
          ["2. 소리 내어 읽기", "지문을 읽고 녹음해서 내요."],
          ["3. 해석하기", "스스로 해석해서 타이핑해요."],
          ["4. 단어 테스트", "고급 어휘 10개를 익혀요. (도전)"],
        ].map(([t, d]) => (
          <div className="card" key={t} style={{ margin: 0 }}>
            <h3 style={{ marginTop: 0 }}>{t}</h3>
            <p className="muted small">{d}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
