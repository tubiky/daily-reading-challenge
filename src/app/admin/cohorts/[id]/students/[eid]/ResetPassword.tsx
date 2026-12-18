"use client";

import { useFormAction } from "@/components/useFormAction";
import { resetStudentPassword } from "@/app/actions/admin";
import FormMessage from "@/components/FormMessage";

export default function ResetPassword({ studentId }: { studentId: string }) {
  const [state, action, pending] = useFormAction(resetStudentPassword, null);
  return (
    <form onSubmit={action} className="row">
      <input type="hidden" name="student_id" value={studentId} />
      <input name="password" type="text" placeholder="새 비밀번호 (6자 이상)" minLength={6} required style={{ flex: "1 1 200px", width: "auto" }} />
      <button className="btn small" disabled={pending}>바꾸기</button>
      <div style={{ flexBasis: "100%" }}><FormMessage state={state} /></div>
    </form>
  );
}
