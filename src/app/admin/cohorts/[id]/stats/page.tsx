import Link from "next/link";
import { requireCohortAccess } from "@/lib/admin";
import { cohortStats } from "@/lib/stats";
import { fmtSecs } from "@/lib/time";
import LineChart from "@/components/LineChart";

export const dynamic = "force-dynamic";

const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

export default async function Stats({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const { id } = await params;
  const { s: sel } = await searchParams;
  const { c } = await requireCohortAccess(id);
  const { students, daily } = await cohortStats(c);
  const labels = daily.map((d) => `${d.day}`);
  const picked = students.find((x) => x.enrollmentId === sel) ?? null;

  return (
    <main className="container">
      <p className="small"><Link href="/admin/cohorts">회차 관리</Link> › <Link href={`/admin/cohorts/${c.id}`}>{c.title}</Link> › 통계</p>
      <div className="row">
        <h1 style={{ margin: 0 }}>독해 시간 분석</h1>
        <span className="spacer" />
        <a className="btn small secondary" href={`/api/cohorts/${c.id}/results-xlsx`}>결과 엑셀로 내려받기</a>
      </div>
      <p className="small muted">
        독해 시간은 해석을 시작해서 제출할 때까지 걸린 시간이에요. <b>분당 단어 수</b>는 지문 단어 수 ÷ 독해 시간(분)으로, 지문 길이가 달라도 비교할 수 있어요. 높을수록 빨리 읽고 해석한 거예요.
      </p>

      {students.length === 0 ? <div className="msg info">승인된 학생이 아직 없어요.</div> : (
        <>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{picked ? `${picked.studentNo} ${picked.name} · 날짜별 분당 단어 수` : "반 평균 · 날짜별 분당 단어 수"}</h2>
            <LineChart
              title="날짜별 분당 단어 수" labels={labels} unit="단어/분"
              series={[
                ...(picked ? [{ name: `${picked.name}`, values: picked.days.map((d) => d.wpm), color: "#d81b60" }] : []),
                { name: "반 평균", values: daily.map((d) => r1(d.avgWpm)), color: "#1565c0", dashed: !!picked },
              ]}
            />
            {picked && <p className="small"><Link href="?">반 평균만 보기</Link></p>}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>날짜별 완료율</h2>
            <LineChart title="날짜별 완료율" labels={labels} unit="%" height={160} fixedMax={100}
              series={[{ name: "완료한 학생 비율", values: daily.map((d) => (d.state === "locked" ? null : Math.round(d.doneRate * 100))), color: "#2e7d32" }]} />
          </div>

          <div className="card table-wrap">
            <h2 style={{ marginTop: 0 }}>학생별 요약 <span className="small muted">· 이름을 누르면 그 학생 그래프를 봐요</span></h2>
            <table>
              <thead>
                <tr><th>학번</th><th>이름</th><th>완료</th><th>심화</th><th>지각</th><th>미완료</th><th>평균 독해 시간</th><th>평균 분당 단어</th><th>전반→후반</th><th>단어 평균</th><th>확인 필요</th></tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const ch = s.firstHalfWpm !== null && s.secondHalfWpm !== null ? s.secondHalfWpm - s.firstHalfWpm : null;
                  return (
                    <tr key={s.enrollmentId} style={s.enrollmentId === sel ? { background: "var(--brand-soft)" } : undefined}>
                      <td>{s.studentNo}</td>
                      <td><Link href={`?s=${s.enrollmentId}`}>{s.name}</Link></td>
                      <td>{s.done}</td><td>{s.deep}</td><td>{s.late}</td><td>{s.missed}</td>
                      <td>{s.avgTrSecs !== null ? fmtSecs(Math.round(s.avgTrSecs)) : "-"}</td>
                      <td>{s.avgWpm !== null ? r1(s.avgWpm) : "-"}</td>
                      <td>{ch === null ? <span className="muted small">기록 4일 이상부터</span> : <span style={{ color: ch >= 0 ? "var(--ok)" : "var(--bad)" }}>{ch >= 0 ? "▲" : "▼"} {Math.abs(r1(ch)!)}</span>}</td>
                      <td>{s.avgVocab !== null ? `${r1(s.avgVocab)}/10` : "-"}</td>
                      <td>{s.flagged ? <span className="flag">⚑ {s.flagged}일</span> : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
