import { requireTeacher } from "@/lib/auth";
import { RESOURCES, resourceRows } from "@/lib/resources";
import ResourceUpload from "./ResourceUpload";

export const dynamic = "force-dynamic";

const fmt = (d: Date) => new Date(d).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function Resources() {
  const t = await requireTeacher();
  const rows = await resourceRows();
  return (
    <main className="container narrow">
      <h1>자료실</h1>
      <p className="muted">학교에 바로 올릴 수 있는 <b>운영 계획서 초안</b>이에요. 학교 이름, 학년도, 방학, 운영 날짜, 지도 교사, 학생 수는 ‘○○’로 비워 두었으니 채워 쓰세요. 붙임 참여 학생 명단 양식도 들어 있어요.</p>
      <div className="card" style={{ display: "grid", gap: 14 }}>
        {RESOURCES.map((r) => {
          const row = rows.get(r.key);
          return (
            <div key={r.key} className="row" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <b>{r.label}</b>
                <div className="small muted">{row ? `${row.file_name} · ${fmt(row.updated_at)}에 바꿔 올림` : "기본 서식"}</div>
              </div>
              <a className="btn small" href={`/api/resources/${r.key}`} download>내려받기</a>
              {t.role === "super" && <ResourceUpload rkey={r.key} ext={r.ext} replaced={!!row} />}
            </div>
          );
        })}
      </div>
      <p className="small muted">한글 파일이 열리지 않으면 예비용 .hwpx 파일을 쓰세요. {t.role === "super" ? "운영 규칙이 바뀌면 새 계획서로 바꿔 올리세요. 모든 학교 선생님이 새 파일을 받게 돼요." : "계획서 파일은 전체 관리자가 관리해요."}</p>
    </main>
  );
}
