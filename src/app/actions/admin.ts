"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { hashPassword, requireSuper, requireTeacher, type Teacher } from "@/lib/auth";
import { weekdaySchedule } from "@/lib/time";

export type FormState = { error?: string; ok?: string } | null;

async function canManageSchool(t: Teacher, schoolId: string) {
  return t.role === "super" || t.school_id === schoolId;
}

export async function approveEnrollments(f: FormData) {
  const t = await requireTeacher();
  const ids = f.getAll("ids").map(String);
  const decision = f.get("decision") === "reject" ? "rejected" : "approved";
  if (!ids.length) return;
  if (t.role === "super") {
    await sql`update enrollments set status = ${decision} where id in ${sql(ids)} and status = 'pending'`;
  } else {
    await sql`update enrollments e set status = ${decision} from cohorts c
              where e.cohort_id = c.id and c.school_id = ${t.school_id} and e.id in ${sql(ids)} and e.status = 'pending'`;
  }
  revalidatePath("/admin/approvals");
}

export async function approveTeachers(f: FormData) {
  await requireSuper();
  const ids = f.getAll("ids").map(String);
  const decision = f.get("decision") === "reject" ? "rejected" : "approved";
  if (!ids.length) return;
  await sql`update teachers set status = ${decision} where id in ${sql(ids)} and status = 'pending'`;
  revalidatePath("/admin/approvals");
}

export async function createCohort(_: FormState, f: FormData): Promise<FormState> {
  const t = await requireTeacher();
  const schoolId = t.role === "super" ? String(f.get("school_id") || t.school_id) : t.school_id;
  const setId = String(f.get("set_id") ?? "");
  const title = String(f.get("title") ?? "").trim();
  const start = String(f.get("start") ?? "");
  const skip = String(f.get("skip") ?? "").split(/[,\s]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
  if (!schoolId || !(await canManageSchool(t, schoolId))) return { error: "학교를 확인해 주세요." };
  if (!setId || !title || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "지문 세트, 이름, 시작일을 모두 입력해 주세요." };
  const [cnt] = await sql`select count(*)::int as n from passages where set_id = ${setId}`;
  if (!cnt.n) return { error: "이 세트에 등록된 지문이 없어요." };
  const dates = weekdaySchedule(start, cnt.n, skip);
  const [c] = await sql`insert into cohorts (school_id, set_id, title, dates, created_by)
    values (${schoolId}, ${setId}, ${title}, ${dates}::date[], ${t.id}) returning id`;
  redirect(`/admin/cohorts/${c.id}`);
}

export async function toggleSignup(f: FormData) {
  const t = await requireTeacher();
  const id = String(f.get("id"));
  const [c] = await sql`select school_id from cohorts where id = ${id}`;
  if (!c || !(await canManageSchool(t, c.school_id))) return;
  await sql`update cohorts set signup_open = not signup_open where id = ${id}`;
  revalidatePath(`/admin/cohorts/${id}`);
}

export async function resetStudentPassword(_: FormState, f: FormData): Promise<FormState> {
  const t = await requireTeacher();
  const studentId = String(f.get("student_id"));
  const pw = String(f.get("password") ?? "");
  if (pw.length < 6) return { error: "새 비밀번호는 6자 이상이어야 해요." };
  const [s] = await sql`select school_id from students where id = ${studentId}`;
  if (!s || !(await canManageSchool(t, s.school_id))) return { error: "권한이 없어요." };
  await sql`update students set password_hash = ${await hashPassword(pw)} where id = ${studentId}`;
  return { ok: "비밀번호를 바꿨어요. 학생에게 새 비밀번호를 알려 주세요." };
}

export async function addSchool(_: FormState, f: FormData): Promise<FormState> {
  await requireSuper();
  const name = String(f.get("name") ?? "").trim();
  const city = String(f.get("city") ?? "").trim();
  if (!name || !city) return { error: "학교 이름과 시·군을 입력해 주세요." };
  const [ex] = await sql`select 1 from schools where name = ${name} and city = ${city}`;
  if (ex) return { error: "이미 있는 학교예요." };
  await sql`insert into schools (name, city) values (${name}, ${city})`;
  revalidatePath("/admin/schools");
  return { ok: `${name}을(를) 추가했어요.` };
}

const CITY_RE = /충청북도\s*(청주|충주|제천|보은|옥천|영동|증평|진천|괴산|음성|단양)/;

/** 나이스 교육정보 개방 포털에서 충북 고등학교 목록을 불러온다 (NEIS_API_KEY 필요) */
export async function importNeisSchools(): Promise<FormState> {
  await requireSuper();
  const key = process.env.NEIS_API_KEY;
  if (!key) return { error: "NEIS_API_KEY 환경 변수가 없어요. 설치 안내서의 '학교 목록 불러오기'를 참고해 주세요." };
  let added = 0, updated = 0;
  for (let page = 1; page <= 5; page++) {
    const url = `https://open.neis.go.kr/hub/schoolInfo?KEY=${encodeURIComponent(key)}&Type=json&pIndex=${page}&pSize=1000&ATPT_OFCDC_SC_CODE=M10&SCHUL_KND_SC_NM=${encodeURIComponent("고등학교")}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return { error: `나이스 연결 실패 (${res.status})` };
    const json = await res.json();
    const rows: Record<string, string>[] = json?.schoolInfo?.[1]?.row ?? [];
    if (!rows.length) {
      if (page === 1) return { error: `학교 목록을 받지 못했어요: ${json?.RESULT?.MESSAGE ?? "응답 없음"}` };
      break;
    }
    for (const r of rows) {
      const m = CITY_RE.exec(r.ORG_RDNMA || r.LCTN_SC_NM || "");
      if (!m) continue;
      const out = await sql`
        insert into schools (neis_code, name, city) values (${r.SD_SCHUL_CODE}, ${r.SCHUL_NM}, ${m[1]})
        on conflict (neis_code) do update set name = excluded.name, city = excluded.city
        returning (xmax = 0) as inserted`;
      if (out[0]?.inserted) added++; else updated++;
    }
    if (rows.length < 1000) break;
  }
  revalidatePath("/admin/schools");
  return { ok: `새로 ${added}곳 추가, ${updated}곳 갱신했어요.` };
}

export async function toggleSchool(f: FormData) {
  await requireSuper();
  await sql`update schools set active = not active where id = ${String(f.get("id"))}`;
  revalidatePath("/admin/schools");
}
