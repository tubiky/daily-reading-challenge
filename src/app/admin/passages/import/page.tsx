import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import ImportVocab from "./ImportVocab";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  await requireSuper();
  const sets = await sql<{ id: string; label: string; grade: number; vacation: string }[]>`select id, label, grade, vacation from passage_sets order by sort`;
  return (
    <main className="container">
      <p className="small"><Link href="/admin/passages">← 지문·어휘 목록</Link></p>
      <h1>엑셀로 어휘 일괄 등록</h1>
      <div className="card">
        <ol className="small" style={{ margin: 0, paddingLeft: "1.2em", lineHeight: 1.8 }}>
          <li><a href="/api/passages/vocab-xlsx">지금 어휘를 엑셀로 내려받아</a> 고치거나, 처음 받은 ‘고급 어휘 1000’ 엑셀을 그대로 쓰세요.</li>
          <li>열 이름: <b>세트 · 일차 · 번호 · 단어 · 품사 · 뜻 · 예문 · 예문 해석</b> (‘지문 제목’ 열은 있어도 되고 없어도 돼요). 세트는 ‘1학년 겨울’처럼 적어요. 세트별 시트(시트 이름이 세트)도 읽어요.</li>
          <li>올리면 바뀌는 단어와 지문에서 못 찾는 단어를 먼저 보여 줘요. 확인한 뒤 <b>등록</b>을 누르면 저장돼요. 엑셀에 있는 지문만 바뀌고, 지문마다 1~10번이 모두 있어야 해요.</li>
        </ol>
      </div>
      <ImportVocab sets={sets.map((s) => ({ id: s.id, label: s.label, grade: s.grade, vacation: s.vacation }))} />
    </main>
  );
}
