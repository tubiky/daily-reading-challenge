"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetResource } from "@/app/actions/resources";

export default function ResourceUpload({ rkey, ext, replaced }: { rkey: string; ext: string; replaced: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();

  async function upload(f: File) {
    setMsg(null); setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const res = await fetch(`/api/resources/${rkey}`, { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "올리지 못했어요.");
      setMsg({ kind: "ok", text: "새 파일로 바꿨어요." });
      router.refresh();
    } catch (e) { setMsg({ kind: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }

  return (
    <div style={{ display: "grid", gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        <label className="btn small secondary" style={{ margin: 0 }}>
          {busy ? "올리는 중…" : "새 파일로 바꾸기"}
          <input type="file" accept={`.${ext}`} hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
        {replaced && (
          <button className="btn small ghost" disabled={pending} onClick={() => start(async () => { await resetResource(rkey); setMsg({ kind: "ok", text: "기본 서식으로 되돌렸어요." }); router.refresh(); })}>
            기본 서식으로
          </button>
        )}
      </div>
      {msg && <span className={"small " + (msg.kind === "ok" ? "" : "")} style={{ color: msg.kind === "ok" ? "var(--ok)" : "var(--bad)" }}>{msg.text}</span>}
    </div>
  );
}
