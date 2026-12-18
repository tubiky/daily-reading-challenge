import "server-only";
import { redirect } from "next/navigation";
import { requireStudent } from "./auth";
import { studentEnrollments } from "./data";
import { kstToday } from "./time";

/** 학생의 현재 참여 회차: 승인된 회차 중 진행 중이거나 가장 최근 것 */
export async function currentEnrollment() {
  const st = await requireStudent();
  const all = await studentEnrollments(st.id);
  const approved = all.filter((e) => e.status === "approved");
  const today = kstToday();
  const active =
    approved.find((e) => e.dates[0] <= today && today <= e.dates[e.dates.length - 1]) ??
    approved.find((e) => e.dates[0] > today) ??
    approved[0] ?? null;
  return { st, all, active };
}

export async function requireActiveEnrollment() {
  const r = await currentEnrollment();
  if (!r.active) redirect("/app");
  return { st: r.st, e: r.active };
}
