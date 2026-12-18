import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { sql } from "./db";

const COOKIE = "drc_session";

type Session = { kind: "student" | "teacher"; id: string };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET 환경 변수(32자 이상)가 필요합니다.");
  return new TextEncoder().encode(s);
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function checkPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function startSession(s: Session) {
  const token = await new SignJWT(s)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if ((payload.kind === "student" || payload.kind === "teacher") && typeof payload.id === "string") {
      return { kind: payload.kind, id: payload.id };
    }
  } catch {}
  return null;
}

export type Student = { id: string; school_id: string; student_no: string; name: string; school_name: string };
export type Teacher = {
  id: string;
  school_id: string | null;
  name: string;
  email: string;
  role: "school" | "super";
  status: string;
  school_name: string | null;
};

export async function currentStudent(): Promise<Student | null> {
  const s = await getSession();
  if (!s || s.kind !== "student") return null;
  const rows = await sql<Student[]>`
    select st.id, st.school_id, st.student_no, st.name, sc.name as school_name
    from students st join schools sc on sc.id = st.school_id where st.id = ${s.id}`;
  return rows[0] ?? null;
}

export async function currentTeacher(): Promise<Teacher | null> {
  const s = await getSession();
  if (!s || s.kind !== "teacher") return null;
  const rows = await sql<Teacher[]>`
    select t.id, t.school_id, t.name, t.email, t.role, t.status, sc.name as school_name
    from teachers t left join schools sc on sc.id = t.school_id where t.id = ${s.id}`;
  return rows[0] ?? null;
}

export async function requireStudent() {
  const st = await currentStudent();
  if (!st) redirect("/login");
  return st;
}

export async function requireTeacher() {
  const t = await currentTeacher();
  if (!t) redirect("/login?as=teacher");
  if (t.status !== "approved") redirect("/admin/pending");
  return t;
}

export async function requireSuper() {
  const t = await requireTeacher();
  if (t.role !== "super") redirect("/admin");
  return t;
}
