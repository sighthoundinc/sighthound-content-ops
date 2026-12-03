import * as XLSX from "xlsx";

import { toIsoDateString } from "@/components/blog-import-modal";

// Regression: before 2026-03-31 the import used toISOString().slice(0, 10) on Excel
// date cells, which stored Tuesday for a Wednesday when run from a zone ahead of UTC.
// Jest cannot switch time zone in-process, so run this once per zone: npm run test:dates
describe("blog import keeps the spreadsheet's calendar day", () => {
  it(`reads Wed 2026-01-21 as 2026-01-21 (TZ=${process.env.TZ ?? "system"})`, () => {
    const sheet = XLSX.utils.aoa_to_sheet([["date"], [0]]);
    sheet.A2 = { t: "n", v: 46043, z: "yyyy-mm-dd" }; // Excel serial for 2026-01-21
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "s");
    const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" });

    // Same read options as parseRowsFromBuffer in the import modal.
    const parsed = XLSX.read(buffer, { type: "array", cellDates: true });
    const rows = XLSX.utils.sheet_to_json<unknown[]>(parsed.Sheets.s, { header: 1, raw: true });

    expect(rows[1][0]).toBeInstanceOf(Date);
    expect(toIsoDateString(rows[1][0])).toBe("2026-01-21");
  });
});
