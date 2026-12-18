import "server-only";
import { notFound } from "next/navigation";
import { requireTeacher } from "./auth";
import { allCohorts, cohortsForSchool, getCohort } from "./data";

export async function teacherCohorts() {
  const t = await requireTeacher();
  const cohorts = t.role === "super" ? await allCohorts() : t.school_id ? await cohortsForSchool(t.school_id) : [];
  return { t, cohorts };
}

export async function requireCohortAccess(id: string) {
  const t = await requireTeacher();
  const c = await getCohort(id);
  if (!c || (t.role !== "super" && c.school_id !== t.school_id)) notFound();
  return { t, c };
}
