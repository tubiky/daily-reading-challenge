"use client";

import { useState } from "react";
import { useFormAction } from "@/components/useFormAction";
import { studentLogin, teacherLogin } from "@/app/actions/auth";
import SchoolPicker, { type SchoolOpt } from "@/components/SchoolPicker";
import FormMessage from "@/components/FormMessage";

export default function LoginForms({ schools, initial }: { schools: SchoolOpt[]; initial: "student" | "teacher" }) {
  const [tab, setTab] = useState(initial);
  const [sState, sAction, sPending] = useFormAction(studentLogin, null);
  const [tState, tAction, tPending] = useFormAction(teacherLogin, null);
  return (
    <div className="card">
      <div className="row" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "student"} className={"btn small" + (tab === "student" ? "" : " secondary")} onClick={() => setTab("student")}>학생</button>
        <button type="button" role="tab" aria-selected={tab === "teacher"} className={"btn small" + (tab === "teacher" ? "" : " secondary")} onClick={() => setTab("teacher")}>교사</button>
      </div>
      {tab === "student" ? (
        <form onSubmit={sAction}>
          <SchoolPicker schools={schools} />
          <label htmlFor="student_no">학번</label>
          <input id="student_no" name="student_no" type="text" inputMode="numeric" required />
          <label htmlFor="password">비밀번호</label>
          <input id="password" name="password" type="password" required />
          <FormMessage state={sState} />
          <button className="btn" disabled={sPending} style={{ marginTop: 12 }}>로그인</button>
        </form>
      ) : (
        <form onSubmit={tAction}>
          <label htmlFor="email">이메일</label>
          <input id="email" name="email" type="email" required />
          <label htmlFor="tpassword">비밀번호</label>
          <input id="tpassword" name="password" type="password" required />
          <FormMessage state={tState} />
          <button className="btn" disabled={tPending} style={{ marginTop: 12 }}>로그인</button>
        </form>
      )}
    </div>
  );
}
