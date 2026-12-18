"use client";

import { useFormAction } from "@/components/useFormAction";
import { joinCohort } from "@/app/actions/student";
import FormMessage from "@/components/FormMessage";

export default function JoinForm({ cohorts }: { cohorts: { id: string; title: string }[] }) {
  const [state, action, pending] = useFormAction(joinCohort, null);
  return (
    <form onSubmit={action} className="card">
      <h2 style={{ marginTop: 0 }}>새 챌린지 참여 신청</h2>
      <label htmlFor="cohort_id">챌린지</label>
      <select id="cohort_id" name="cohort_id" required>
        {cohorts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select>
      <label htmlFor="nickname">이번 챌린지에서 쓸 별명</label>
      <input id="nickname" name="nickname" type="text" maxLength={12} required />
      <FormMessage state={state} />
      <button className="btn" disabled={pending} style={{ marginTop: 12 }}>참여 신청</button>
    </form>
  );
}
