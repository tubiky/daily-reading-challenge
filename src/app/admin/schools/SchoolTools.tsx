"use client";

import { useFormAction } from "@/components/useFormAction";
import { addSchool, importNeisSchools } from "@/app/actions/admin";
import { CITIES } from "@/components/SchoolPicker";
import FormMessage from "@/components/FormMessage";

export default function SchoolTools({ hasKey }: { hasKey: boolean }) {
  const [iState, iAction, iPending] = useFormAction(async () => importNeisSchools(), null);
  const [aState, aAction, aPending] = useFormAction(addSchool, null);
  return (
    <div className="grid2">
      <form onSubmit={iAction} className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>나이스에서 불러오기</h3>
        <p className="small muted">충청북도교육청 소속 고등학교를 시·군별로 한 번에 불러와요. 해마다 한 번 눌러 새로 고치세요.</p>
        {!hasKey && <p className="small msg warn">NEIS_API_KEY 환경 변수를 먼저 넣어야 해요.</p>}
        <FormMessage state={iState} />
        <button className="btn" disabled={iPending || !hasKey}>{iPending ? "불러오는 중…" : "충북 고등학교 불러오기"}</button>
      </form>
      <form onSubmit={aAction} className="card" style={{ margin: 0 }}>
        <h3 style={{ marginTop: 0 }}>직접 추가</h3>
        <label htmlFor="city">시·군</label>
        <select id="city" name="city" required>
          <option value="">선택하세요</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label htmlFor="name">학교 이름</label>
        <input id="name" name="name" type="text" required />
        <FormMessage state={aState} />
        <button className="btn" disabled={aPending} style={{ marginTop: 8 }}>추가</button>
      </form>
    </div>
  );
}
