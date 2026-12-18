import "server-only";
import writeExcelFile from "write-excel-file/node";

type Cell = string | number | null;
export type SheetSpec = { sheet: string; header: string[]; rows: Cell[][]; widths?: number[] };

/** 머리글을 굵게 한 표 형태 엑셀 파일 */
export async function buildXlsx(sheets: SheetSpec[]): Promise<Buffer> {
  const data = sheets.map((s) => ({
    sheet: s.sheet.slice(0, 31),
    data: [
      s.header.map((h) => ({ value: h, fontWeight: "bold" as const, backgroundColor: "#E8EEF6" })),
      ...s.rows.map((r) => r.map((v) => (v === null || v === "" ? null : { value: v }))),
    ],
    columns: (s.widths ?? s.header.map(() => 14)).map((width) => ({ width })),
    stickyRowsCount: 1,
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out = await writeExcelFile(data as any).toBuffer();
  return Buffer.from(out as unknown as Uint8Array);
}

export function xlsxResponse(buf: Buffer, fileName: string) {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="download.xlsx"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "no-store",
    },
  });
}
