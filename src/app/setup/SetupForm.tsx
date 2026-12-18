"use client";

import { useFormAction } from "@/components/useFormAction";
import { setupSuper } from "@/app/actions/auth";
import { CITIES } from "@/components/SchoolPicker";
import FormMessage from "@/components/FormMessage";

export default function SetupForm() {
  const [state, action, pending] = useFormAction(setupSuper, null);
  return (
    <form onSubmit={action} className="card">
      <label htmlFor="setup_token">설치 코드</label>
      <input id="setup_token" name="setup_token" type="password" required />
      <div className="grid2">
        <div>
          <label htmlFor="city">우리 학교 시·군</label>
          <select id="city" name="city" required>
            <option value="">선택하세요</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="school_name">우리 학교 이름</label>
          <input id="school_name" name="school_name" type="text" placeholder="예: ○○고등학교" required />
        </div>
      </div>
      <label htmlFor="name">이름</label>
      <input id="name" name="name" type="text" required />
      <label htmlFor="email">이메일 (로그인 아이디)</label>
      <input id="email" name="email" type="email" required />
      <label htmlFor="password">비밀번호 (8자 이상)</label>
      <input id="password" name="password" type="password" minLength={8} required />
      <FormMessage state={state} />
      <button className="btn" disabled={pending} style={{ marginTop: 12 }}>전체 관리자 만들기</button>
    </form>
  );
}
