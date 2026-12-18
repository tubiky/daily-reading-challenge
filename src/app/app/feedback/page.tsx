import Link from "next/link";
import { currentEnrollment } from "@/lib/student";
import { studentFeedback } from "@/lib/studentFeedback";
import StudentFeedback from "@/components/feedback/StudentFeedback";

export const dynamic = "force-dynamic";

export default async function FeedbackPage() {
  const { active } = await currentEnrollment();
  if (!active) return <main className="container narrow"><div className="msg info">아직 받은 피드백이 없어요. <Link href="/app">돌아가기</Link></div></main>;
  const items = await studentFeedback(active.id, active.set_id);
  // 종합 피드백을 맨 위에, 그다음 최근 날짜부터
  items.sort((a, b) => (a.day === null ? -1 : b.day === null ? 1 : b.day - a.day));
  return (
    <main className="container narrow">
      <h1>선생님 피드백</h1>
      <p className="muted">{active.title}</p>
      {items.length ? <StudentFeedback items={items} /> : <div className="msg info">아직 받은 피드백이 없어요. 선생님이 피드백을 보내면 여기에 모여요.</div>}
    </main>
  );
}
