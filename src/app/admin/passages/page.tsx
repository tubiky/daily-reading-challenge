import Link from "next/link";
import { sql } from "@/lib/db";
import { requireTeacher } from "@/lib/auth";
import { getPassage, getVocab } from "@/lib/data";
import BoldPassage from "@/components/BoldPassage";

export const dynamic = "force-dynamic";

export default async function Passages({ searchParams }: { searchParams: Promise<{ set?: string; day?: string }> }) {
  await requireTeacher();
  const q = await searchParams;
  const sets = await sql<{ id: string; label: string }[]>`select id, label from passage_sets order by sort`;
  const setId = sets.find((s) => s.id === q.set)?.id ?? sets[0]?.id;
  const list = await sql<{ day: number; title: string; field: string; word_count: number }[]>`
    select day, title, field, word_count from passages where set_id = ${setId} order by day`;
  const day = Number(q.day) || 1;
  const p = await getPassage(setId, day);
  const vocab = p ? await getVocab(p.id) : [];
  return (
    <main className="container">
      <h1>지문·어휘</h1>
      <div className="row">
        {sets.map((s) => (
          <Link key={s.id} href={`?set=${s.id}`} className={"btn small" + (s.id === setId ? "" : " secondary")}>{s.label}</Link>
        ))}
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>일차</th><th>제목</th><th>분야</th><th>단어 수</th></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.day} style={x.day === day ? { background: "var(--brand-soft)" } : undefined}>
                <td>{x.day}</td><td><Link href={`?set=${setId}&day=${x.day}`}>{x.title}</Link></td><td>{x.field}</td><td>{x.word_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {p && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{day}일차 미리 보기 · {p.title}</h2>
          <p className="small muted">학생 화면과 똑같이 고급 어휘가 굵게 표시돼요.</p>
          <BoldPassage body={p.body} vocab={vocab} showMeaning />
          <h3>고급 어휘 10개</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>단어</th><th>품사</th><th>뜻</th><th>예문</th><th>예문 해석</th></tr></thead>
              <tbody>
                {vocab.map((v) => (
                  <tr key={v.id}><td className="vw">{v.word}</td><td>{v.pos}</td><td>{v.meaning}</td><td lang="en">{v.example}</td><td>{v.example_ko}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="small muted">지문 수정, 음성 파일 올리기, 엑셀 일괄 등록은 2단계에서 추가돼요.</p>
    </main>
  );
}
