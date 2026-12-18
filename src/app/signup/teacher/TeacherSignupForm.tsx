"use client";

import { useFormAction } from "@/components/useFormAction";
import { teacherSignup } from "@/app/actions/auth";
import SchoolPicker, { type SchoolOpt } from "@/components/SchoolPicker";
import FormMessage from "@/components/FormMessage";

export default function TeacherSignupForm({ schools }: { schools: SchoolOpt[] }) {
  const [state, action, pending] = useFormAction(teacherSignup, null);
  return (
    <form onSubmit={action} className="card">
      <SchoolPicker schools={schools} />
      <label htmlFor="name">이름</label>
      <input id="name" name="name" type="text" required />
      <label htmlFor="email">이메일 (로그인 아이디)</label>
      <input id="email" name="email" type="email" required />
      <label htmlFor="password">비밀번호 (8자 이상)</label>
      <input id="password" name="password" type="password" minLength={8} required />
      <FormMessage state={state} />
      <button className="btn" disabled={pending} style={{ marginTop: 12 }}>{pending ? "신청 중…" : "가입 신청"}</button>
    </form>
  );
}
