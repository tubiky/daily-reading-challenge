"use client";

import { useState } from "react";
import { useFormAction } from "@/components/useFormAction";
import Link from "next/link";
import { studentSignup } from "@/app/actions/auth";
import { CITIES } from "@/components/SchoolPicker";
import FormMessage from "@/components/FormMessage";

type School = { id: string; name: string; city: string };
type Cohort = { id: string; school_id: string; title: string };

export default function StudentSignupForm({ schools, cohorts }: { schools: School[]; cohorts: Cohort[] }) {
  const [state, action, pending] = useFormAction(studentSignup, null);
  const [city, setCity] = useState("");
  const [school, setSchool] = useState("");
  const list = schools.filter((s) => s.city === city);
  const open = cohorts.filter((c) => c.school_id === school);

  return (
    <form onSubmit={action} className="card">
      <div className="grid2">
        <div>
          <label htmlFor="city">시·군</label>
          <select id="city" value={city} onChange={(e) => { setCity(e.target.value); setSchool(""); }} required>
            <option value="">선택하세요</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="school_id">학교</label>
          <select id="school_id" name="school_id" value={school} onChange={(e) => setSchool(e.target.value)} required disabled={!city}>
            <option value="">{city ? "학교를 고르세요" : "시·군을 먼저 고르세요"}</option>
            {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      <label htmlFor="cohort_id">참여할 챌린지</label>
      <select id="cohort_id" name="cohort_id" required disabled={!school}>
        {!school && <option value="">학교를 먼저 고르세요</option>}
        {school && !open.length && <option value="">지금 신청을 받는 챌린지가 없어요</option>}
        {open.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select>

      <div className="grid2">
        <div>
          <label htmlFor="student_no">학번</label>
          <input id="student_no" name="student_no" type="text" inputMode="numeric" placeholder="예: 10101" required />
        </div>
        <div>
          <label htmlFor="name">이름</label>
          <input id="name" name="name" type="text" required />
        </div>
      </div>
      <label htmlFor="nickname">별명 <span className="muted small">(대시보드에 보이는 이름, 실명·학번 사용 불가)</span></label>
      <input id="nickname" name="nickname" type="text" maxLength={12} required />
      <div className="grid2">
        <div>
          <label htmlFor="password">비밀번호 (6자 이상)</label>
          <input id="password" name="password" type="password" minLength={6} required />
        </div>
        <div>
          <label htmlFor="password2">비밀번호 확인</label>
          <input id="password2" name="password2" type="password" minLength={6} required />
        </div>
      </div>
      <label className="check">
        <input type="checkbox" name="agree" />
        <span><Link href="/guide" target="_blank">참여 안내</Link>를 읽었고, 규칙을 지킬게요.</span>
      </label>
      <FormMessage state={state} />
      <button className="btn" disabled={pending} style={{ marginTop: 12 }}>{pending ? "신청 중…" : "가입 신청"}</button>
    </form>
  );
}
