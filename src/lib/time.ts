// 모든 날짜 판단은 한국 시간(KST) 기준

export function kstToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now); // YYYY-MM-DD
}

export function kstDateOf(d: Date | string): string {
  return kstToday(typeof d === "string" ? new Date(d) : d);
}

function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function weekday(iso: string) {
  return new Date(iso + "T00:00:00Z").getUTCDay(); // 0 일 … 6 토
}

export function nextWeekday(iso: string) {
  let d = addDays(iso, 1);
  while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
  return d;
}

/** 시작일부터 평일만 골라 n일치 공개 날짜를 만든다 */
export function weekdaySchedule(start: string, n: number, skip: string[] = []) {
  const out: string[] = [];
  let d = start;
  while (out.length < n) {
    if (weekday(d) !== 0 && weekday(d) !== 6 && !skip.includes(d)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export type DayState = "locked" | "open" | "late" | "closed";

/** 지문 공개일 기준 상태: 공개 전 / 당일 / 다음 운영일까지(지각) / 마감 */
export function dayState(releaseDate: string, deadlineDate: string, today = kstToday()): DayState {
  if (today < releaseDate) return "locked";
  if (today === releaseDate) return "open";
  if (today <= deadlineDate) return "late";
  return "closed";
}

/** 마감일: 다음 운영일(회차 일정의 다음 날짜, 없으면 다음 평일) */
export function deadlineFor(dates: string[], dayIndex: number) {
  return dates[dayIndex + 1] ?? nextWeekday(dates[dayIndex]);
}

export function fmtDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  const w = "일월화수목금토"[d.getUTCDay()];
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${w})`;
}

export function fmtSecs(s: number | null | undefined) {
  if (s == null) return "-";
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m ? `${m}분 ${r}초` : `${r}초`;
}
