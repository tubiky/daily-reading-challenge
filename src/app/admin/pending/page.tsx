import { redirect } from "next/navigation";
import { currentTeacher } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Pending() {
  const t = await currentTeacher();
  if (!t) redirect("/login?as=teacher");
  if (t.status === "approved") redirect("/admin");
  return (
    <main className="container narrow">
      <div className={"msg " + (t.status === "rejected" ? "error" : "info")}>
        {t.status === "rejected"
          ? "가입 신청이 승인되지 않았어요. 전체 관리자에게 문의해 주세요."
          : `${t.name} 선생님, 가입 신청이 접수되었어요. 전체 관리자가 ${t.school_name} 소속을 확인한 뒤 승인하면 관리자 화면을 쓸 수 있어요.`}
      </div>
      {t.status !== "rejected" && (
        <p className="small">기다리는 동안 학교에 올릴 운영 계획서 초안을 받아 두세요:{" "}
          <a href="/api/resources/plan-hwp" download>한글(.hwp)</a> · <a href="/api/resources/plan-hwpx" download>예비용(.hwpx)</a>
        </p>
      )}
    </main>
  );
}
