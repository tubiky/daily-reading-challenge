"use client";

import { useFormAction } from "@/components/useFormAction";
import { createCohort } from "@/app/actions/admin";
import FormMessage from "@/components/FormMessage";

export default function NewCohortForm({ sets, schools, defaultSchool }: {
  sets: { id: string; label: string }[]; schools: { id: string; name: string; city: string }[]; defaultSchool: string;
}) {
  const [state, action, pending] = useFormAction(createCohort, null);
  return (
    <form onSubmit={action} className="card">
      {schools.length > 0 && (
        <>
          <label htmlFor="school_id">학교</label>
          <select id="school_id" name="school_id" defaultValue={defaultSchool}>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.city} · {s.name}</option>)}
          </select>
        </>
      )}
      <label htmlFor="set_id">지문 세트</label>
      <select id="set_id" name="set_id" required>
        {sets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <label htmlFor="title">회차 이름</label>
      <input id="title" name="title" type="text" placeholder="예: 2027 겨울방학 1학년 1일 1 영어 독해" required />
      <label htmlFor="start">시작일 (1일차)</label>
      <input id="start" name="start" type="date" required />
      <label htmlFor="skip">쉬는 날 <span className="muted small">(공휴일 등, 쉼표로 구분: 2027-01-27, 2027-01-28)</span></label>
      <input id="skip" name="skip" type="text" />
      <FormMessage state={state} />
      <button className="btn" disabled={pending} style={{ marginTop: 12 }}>회차 만들기</button>
    </form>
  );
}
