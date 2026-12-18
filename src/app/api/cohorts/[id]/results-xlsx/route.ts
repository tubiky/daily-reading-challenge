import { NextResponse } from "next/server";
import { currentTeacher } from "@/lib/auth";
import { getCohort } from "@/lib/data";
import { cohortStats } from "@/lib/stats";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const runtime = "nodejs";
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
const min = (s: number | null) => (s === null ? null : Math.round((s / 60) * 10) / 10);

/** 회차 결과 엑셀: 학생별 요약 + 날짜별 기록 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await currentTeacher();
  if (!t || t.status !== "approved") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  const c = await getCohort(id);
  if (!c || (t.role !== "super" && c.school_id !== t.school_id)) return NextResponse.json({ error: "회차를 찾을 수 없어요." }, { status: 404 });
  const { students } = await cohortStats(c);
  const buf = await buildXlsx([
    {
      sheet: "학생별 요약",
      header: ["학번", "이름", "별명", "완료 일수", "심화 완료 일수", "지각 완료 일수", "미완료 일수", "평균 독해 시간(분)", "평균 분당 단어 수", "단어 테스트 평균(10점)", "확인 필요 일수"],
      rows: students.map((s) => [s.studentNo, s.name, s.nickname, s.done, s.deep, s.late, s.missed, min(s.avgTrSecs), r1(s.avgWpm), r1(s.avgVocab), s.flagged]),
      widths: [10, 10, 12, 10, 13, 13, 11, 17, 16, 19, 13],
    },
    {
      sheet: "날짜별 기록",
      header: ["학번", "이름", "일차", "날짜", "상태", "독해 시간(분)", "분당 단어 수", "단어 점수", "녹음 길이(초)", "입력 패턴"],
      rows: students.flatMap((s) => s.days.map((d) => [s.studentNo, s.name, d.day, d.date, d.status || (d.state === "locked" ? "공개 전" : ""), min(d.trSecs), d.wpm, d.vocab, d.recSecs, d.suspicion])),
      widths: [10, 10, 6, 12, 10, 13, 12, 9, 13, 10],
    },
  ]);
  return xlsxResponse(buf, `${c.title} 결과.xlsx`);
}
