// 직접 해석했는지 판단하는 참고 지표 (관리자 화면에만 표시)

export type TypingStats = {
  inputEvents: number;      // 입력 이벤트 수
  insertedChars: number;    // 입력한 글자 수
  deletedChars: number;     // 지운 글자 수
  bigInserts: number;       // 한 번에 15자 이상 들어온 횟수
  pauses: number;           // 5초 이상 멈춘 횟수
  pasteAttempts: number;    // 붙여넣기·끌어다 놓기 시도
  blurCount: number;        // 다른 탭·앱으로 나간 횟수
  hiddenSecs: number;       // 나가 있던 시간(초)
  burstAfterBlur: number;   // 돌아온 직후 10초 안에 40자 이상 입력한 횟수
  intervalCv: number | null; // 입력 간격의 변동 계수(작을수록 기계처럼 고름)
};

export type Suspicion = { level: "none" | "watch" | "high"; score: number; reasons: string[] };

export function judge(s: TypingStats, finalLength: number): Suspicion {
  const reasons: string[] = [];
  let score = 0;
  if (s.pasteAttempts > 0) { score += 2; reasons.push(`붙여넣기 시도 ${s.pasteAttempts}회`); }
  if (s.bigInserts > 0) { score += 3; reasons.push(`한 번에 많은 글자 입력 ${s.bigInserts}회`); }
  if (s.burstAfterBlur > 0) { score += 2; reasons.push(`화면 이탈 후 몰아서 입력 ${s.burstAfterBlur}회`); }
  if (s.insertedChars > 80 && finalLength > 0) {
    const editRatio = s.deletedChars / s.insertedChars;
    if (editRatio < 0.02) { score += 1; reasons.push("수정·삭제가 거의 없음"); }
  }
  if (s.intervalCv != null && s.insertedChars > 80 && s.intervalCv < 0.35) {
    score += 1; reasons.push("입력 속도가 지나치게 고름");
  }
  if (s.insertedChars > 80 && s.pauses === 0) { score += 1; reasons.push("생각하며 멈춘 구간이 없음"); }
  if (s.insertedChars < finalLength * 0.8) { score += 3; reasons.push("입력한 글자 수보다 최종 글자 수가 많음"); }
  const level = score >= 4 ? "high" : score >= 2 ? "watch" : "none";
  return { level, score, reasons };
}
