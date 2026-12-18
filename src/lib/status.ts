import type { DailyRecord } from "./data";

export type Cell = { cls: "deep" | "ok" | "late" | "prog" | "miss" | ""; text: string; flag: boolean; flagWhy: string[] };

export function cellFor(r: DailyRecord | undefined, state: string, audioSecsEstimate: number): Cell {
  const why: string[] = [];
  const s = r?.suspicion as { level?: string; reasons?: string[] } | null | undefined;
  if (s && s.level && s.level !== "none") why.push(...(s.reasons ?? []));
  if (r?.recording_secs != null && Number(r.recording_secs) < audioSecsEstimate * 0.5) why.push(`짧은 녹음 (${Math.round(Number(r.recording_secs))}초)`);
  const flag = why.length > 0;
  if (r?.completed_at && r.vocab_done_at) return { cls: "deep", text: "심", flag, flagWhy: why };
  if (r?.completed_at) return { cls: r.late ? "late" : "ok", text: r.late ? "지" : "완", flag, flagWhy: why };
  if (r && (r.listen_done_at || r.read_done_at)) return { cls: state === "closed" ? "miss" : "prog", text: "중", flag, flagWhy: why };
  if (state === "closed") return { cls: "miss", text: "미", flag, flagWhy: why };
  return { cls: "", text: state === "locked" ? "" : "·", flag, flagWhy: why };
}

/** 지문 낭독에 걸리는 대략적인 시간(초): 분당 130단어 기준 */
export function readingSecs(wordCount: number) {
  return Math.round((wordCount / 130) * 60);
}
