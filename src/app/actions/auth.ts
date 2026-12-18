"use server";

import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { checkPassword, endSession, hashPassword, startSession } from "@/lib/auth";

export type FormState = { error?: string; ok?: string } | null;

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function studentSignup(_: FormState, f: FormData): Promise<FormState> {
  const schoolId = s(f, "school_id");
  const cohortId = s(f, "cohort_id");
  const studentNo = s(f, "student_no");
  const name = s(f, "name");
  const nickname = s(f, "nickname");
  const pw = s(f, "password");
  const pw2 = s(f, "password2");
  if (!schoolId || !cohortId) return { error: "학교와 참여할 챌린지를 골라 주세요." };
  if (!/^\d{4,6}$/.test(studentNo)) return { error: "학번은 숫자 4~6자리로 입력해 주세요. (예: 10101)" };
  if (name.length < 2) return { error: "이름을 입력해 주세요." };
  if (nickname.length < 2 || nickname.length > 12) return { error: "별명은 2~12자로 정해 주세요." };
  if (nickname === name || nickname.includes(studentNo)) return { error: "별명에는 실명이나 학번을 쓸 수 없어요." };
  if (pw.length < 6) return { error: "비밀번호는 6자 이상으로 정해 주세요." };
  if (pw !== pw2) return { error: "비밀번호 확인이 일치하지 않아요." };
  if (f.get("agree") !== "on") return { error: "참여 안내를 읽고 확인란에 체크해 주세요." };

  const cohort = await sql`select id from cohorts where id = ${cohortId} and school_id = ${schoolId} and signup_open`;
  if (!cohort[0]) return { error: "지금은 이 챌린지에 참여 신청을 받지 않아요." };
  const exist = await sql`select id from students where school_id = ${schoolId} and student_no = ${studentNo}`;
  if (exist[0]) return { error: "이미 가입된 학번이에요. 로그인한 뒤 챌린지 참여를 신청해 주세요." };
  const nick = await sql`select 1 from enrollments where cohort_id = ${cohortId} and nickname = ${nickname}`;
  if (nick[0]) return { error: "같은 챌린지에 이미 있는 별명이에요. 다른 별명을 정해 주세요." };

  const hash = await hashPassword(pw);
  const [st] = await sql`
    insert into students (school_id, student_no, name, password_hash) values (${schoolId}, ${studentNo}, ${name}, ${hash})
    returning id`;
  await sql`insert into enrollments (cohort_id, student_id, nickname) values (${cohortId}, ${st.id}, ${nickname})`;
  await startSession({ kind: "student", id: st.id });
  redirect("/app");
}

export async function teacherSignup(_: FormState, f: FormData): Promise<FormState> {
  const schoolId = s(f, "school_id");
  const name = s(f, "name");
  const email = s(f, "email").toLowerCase();
  const pw = s(f, "password");
  if (!schoolId) return { error: "학교를 골라 주세요." };
  if (name.length < 2) return { error: "이름을 입력해 주세요." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (pw.length < 8) return { error: "비밀번호는 8자 이상으로 정해 주세요." };
  const exist = await sql`select 1 from teachers where email = ${email}`;
  if (exist[0]) return { error: "이미 가입된 이메일이에요." };
  const hash = await hashPassword(pw);
  const [t] = await sql`insert into teachers (school_id, name, email, password_hash) values (${schoolId}, ${name}, ${email}, ${hash}) returning id`;
  await startSession({ kind: "teacher", id: t.id });
  redirect("/admin/pending");
}

export async function studentLogin(_: FormState, f: FormData): Promise<FormState> {
  const schoolId = s(f, "school_id");
  const studentNo = s(f, "student_no");
  const pw = s(f, "password");
  if (!schoolId || !studentNo || !pw) return { error: "학교, 학번, 비밀번호를 모두 입력해 주세요." };
  const [st] = await sql`select id, password_hash from students where school_id = ${schoolId} and student_no = ${studentNo}`;
  if (!st || !(await checkPassword(pw, st.password_hash))) return { error: "학번 또는 비밀번호가 맞지 않아요." };
  await startSession({ kind: "student", id: st.id });
  redirect("/app");
}

export async function teacherLogin(_: FormState, f: FormData): Promise<FormState> {
  const email = s(f, "email").toLowerCase();
  const pw = s(f, "password");
  const [t] = await sql`select id, password_hash from teachers where email = ${email}`;
  if (!t || !(await checkPassword(pw, t.password_hash))) return { error: "이메일 또는 비밀번호가 맞지 않아요." };
  await startSession({ kind: "teacher", id: t.id });
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/");
}

/** 처음 한 번: 전체 관리자 계정 만들기 (교사 계정이 하나도 없을 때만) */
export async function setupSuper(_: FormState, f: FormData): Promise<FormState> {
  const any = await sql`select 1 from teachers limit 1`;
  if (any[0]) return { error: "이미 관리자 계정이 있어요. 로그인해 주세요." };
  const token = s(f, "setup_token");
  if (!process.env.SETUP_TOKEN || token !== process.env.SETUP_TOKEN) return { error: "설치 코드가 맞지 않아요." };
  const schoolName = s(f, "school_name");
  const city = s(f, "city");
  const name = s(f, "name");
  const email = s(f, "email").toLowerCase();
  const pw = s(f, "password");
  if (!schoolName || !city || !name || !email || pw.length < 8) return { error: "모든 칸을 채워 주세요. 비밀번호는 8자 이상이에요." };
  let schoolId: string;
  const [ex] = await sql`select id from schools where name = ${schoolName} and city = ${city}`;
  if (ex) schoolId = ex.id;
  else {
    const [sc] = await sql`insert into schools (name, city) values (${schoolName}, ${city}) returning id`;
    schoolId = sc.id;
  }
  const hash = await hashPassword(pw);
  const [t] = await sql`
    insert into teachers (school_id, name, email, password_hash, role, status)
    values (${schoolId}, ${name}, ${email}, ${hash}, 'super', 'approved') returning id`;
  await startSession({ kind: "teacher", id: t.id });
  redirect("/admin");
}
