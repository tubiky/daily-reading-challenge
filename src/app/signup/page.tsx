import Link from "next/link";

export default function SignupChoice() {
  return (
    <main className="container narrow">
      <h1>가입 신청</h1>
      <p className="muted">학생인지 교사인지 먼저 골라 주세요.</p>
      <div className="grid2">
        <Link href="/signup/student" className="card" style={{ textDecoration: "none", color: "inherit" }}>
          <h3 style={{ marginTop: 0 }}>학생</h3>
          <p className="muted small">학교 선생님이 승인하면 챌린지를 시작할 수 있어요.</p>
        </Link>
        <Link href="/signup/teacher" className="card" style={{ textDecoration: "none", color: "inherit" }}>
          <h3 style={{ marginTop: 0 }}>교사</h3>
          <p className="muted small">전체 관리자가 승인하면 우리 학교 챌린지를 운영할 수 있어요.</p>
        </Link>
      </div>
    </main>
  );
}
