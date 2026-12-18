import "server-only";
import { sql } from "./db";

/** 교사용 자료실 파일 목록. 바꿔 올린 파일이 없으면 사이트에 들어 있는 기본 파일. */
export const RESOURCES = [
  { key: "plan-hwp", label: "운영 계획서 초안 (한글 .hwp)", ext: "hwp", defaultName: "1일 1 영어 독해 챌린지 운영 계획 초안.hwp" },
  { key: "plan-hwpx", label: "운영 계획서 초안 (예비용 .hwpx)", ext: "hwpx", defaultName: "1일 1 영어 독해 챌린지 운영 계획 초안.hwpx" },
] as const;
export type ResourceKey = (typeof RESOURCES)[number]["key"];

export const defaultUrl = (name: string) => `/resources/${encodeURIComponent(name)}`;

export async function resourceRows() {
  const rows = await sql<{ key: string; path: string; file_name: string; size: number; updated_at: Date }[]>`select * from site_files`;
  return new Map(rows.map((r) => [r.key, r]));
}
