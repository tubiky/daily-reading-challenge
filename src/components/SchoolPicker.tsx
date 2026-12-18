"use client";

import { useState } from "react";

export const CITIES = ["청주", "충주", "제천", "보은", "옥천", "영동", "증평", "진천", "괴산", "음성", "단양"];

export type SchoolOpt = { id: string; name: string; city: string };

/** 시·군을 먼저 고르면 그 지역 고등학교만 목록에 뜬다 */
export default function SchoolPicker({ schools, name = "school_id", defaultId }: { schools: SchoolOpt[]; name?: string; defaultId?: string }) {
  const initial = schools.find((s) => s.id === defaultId);
  const [city, setCity] = useState(initial?.city ?? "");
  const [school, setSchool] = useState(initial?.id ?? "");
  const list = schools.filter((s) => s.city === city);
  return (
    <div className="grid2">
      <div>
        <label htmlFor="city">시·군</label>
        <select id="city" value={city} onChange={(e) => { setCity(e.target.value); setSchool(""); }} required>
          <option value="">선택하세요</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={name}>학교</label>
        <select id={name} name={name} value={school} onChange={(e) => setSchool(e.target.value)} required disabled={!city}>
          <option value="">{city ? (list.length ? "학교를 고르세요" : "등록된 학교가 없어요") : "시·군을 먼저 고르세요"}</option>
          {list.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
