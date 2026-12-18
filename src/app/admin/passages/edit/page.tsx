import Link from "next/link";
import { sql } from "@/lib/db";
import { requireSuper } from "@/lib/auth";
import { getPassage, getVocab } from "@/lib/data";
import PassageEditor from "./PassageEditor";

export const dynamic = "force-dynamic";

export default async function EditPassage({ searchParams }: { searchParams: Promise<{ set?: string; day?: string }> }) {
  await requireSuper();
  const q = await searchParams;
  const [set] = await sql<{ id: string; label: string }[]>`select id, label from passage_sets where id = ${q.set ?? ""}`;
  const day = Number(q.day);
  const p = set ? await getPassage(set.id, day) : null;
  if (!set || !p) return <main className="container"><div className="msg error">지문을 찾을 수 없어요. <Link href="/admin/passages">목록으로</Link></div></main>;
  const vocab = await getVocab(p.id);
  const audioUrl = p.audio_path
    ? (p.audio_path.startsWith("/") ? p.audio_path : `/api/file?p=${encodeURIComponent(p.audio_path)}`)
    : `/audio/${p.set_id}/${String(p.day).padStart(2, "0")}.mp3`;
  return (
    <main className="container">
      <p className="small"><Link href={`/admin/passages?set=${set.id}&day=${day}`}>← 지문·어휘 목록</Link></p>
      <h1>지문 수정</h1>
      <PassageEditor
        setId={set.id} setLabel={set.label} day={day}
        initial={{
          title: p.title, field: p.field, body: p.body, teacherNote: p.teacher_note ?? "",
          vocab: vocab.map((v) => ({ word: v.word, pos: v.pos, meaning: v.meaning, example: v.example, example_ko: v.example_ko, manualForms: v.forms_manual ? v.forms : null })),
        }}
        audio={{ url: audioUrl, uploaded: !!p.audio_path && !p.audio_path.startsWith("/") }}
      />
    </main>
  );
}
