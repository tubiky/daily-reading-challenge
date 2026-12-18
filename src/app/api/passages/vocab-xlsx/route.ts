import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentTeacher } from "@/lib/auth";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const runtime = "nodejs";

/** 지금 사이트에 들어 있는 어휘 전체를 엑셀로. 고쳐서 ‘엑셀로 어휘 일괄 등록’에 다시 올릴 수 있는 형식이다. */
export async function GET() {
  const t = await currentTeacher();
  if (!t || t.status !== "approved") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  const rows = await sql<{ label: string; day: number; title: string; ord: number; word: string; pos: string; meaning: string; example: string; example_ko: string }[]>`
    select s.label, p.day, p.title, v.ord, v.word, v.pos, v.meaning, v.example, v.example_ko
    from vocab v join passages p on p.id = v.passage_id join passage_sets s on s.id = p.set_id
    order by s.sort, p.day, v.ord`;
  const buf = await buildXlsx([{
    sheet: "전체",
    header: ["세트", "일차", "지문 제목", "번호", "단어", "품사", "뜻", "예문", "예문 해석"],
    rows: rows.map((r) => [r.label, r.day, r.title, r.ord, r.word, r.pos, r.meaning, r.example, r.example_ko]),
    widths: [14, 6, 36, 6, 18, 6, 28, 60, 50],
  }]);
  return xlsxResponse(buf, "1일 1 영어 독해 챌린지 고급 어휘.xlsx");
}
