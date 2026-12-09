import { neutralizeCsvFormula } from "@/lib/csv-safe";
import { generateCSV, escapeCSV } from "@/lib/calendar-export";
import { addDaysToDateKey } from "@/lib/date-key";
import { toIsoDateString } from "@/components/blog-import-modal";

describe("CSV exports", () => {
  it("defuses spreadsheet formulas", () => {
    for (const value of ["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\tx"]) {
      expect(neutralizeCsvFormula(value)).toBe(`'${value}`);
    }
    expect(neutralizeCsvFormula("Plain title")).toBe("Plain title");
    expect(escapeCSV("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
  });

  it("starts the calendar CSV with a UTF-8 BOM", () => {
    const csv = generateCSV([
      { id: "1", title: "It’s – fine", scheduledDate: "2026-12-09", type: "blog", status: "x", site: "SH", dayOfWeek: "Wed" },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });
});

describe("addDaysToDateKey", () => {
  it("moves across month and year ends", () => {
    expect(addDaysToDateKey("2026-12-29", 6)).toBe("2027-01-04");
    expect(addDaysToDateKey("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("import date text", () => {
  it("refuses day/month order it would have to guess", () => {
    expect(toIsoDateString("03-04-2026")).toBe("03-04-2026");
    expect(toIsoDateString("03/04/2026")).toBe("03/04/2026");
  });
  it("accepts unambiguous and ISO dates", () => {
    expect(toIsoDateString("2026-03-04")).toBe("2026-03-04");
    expect(toIsoDateString("25-03-2026")).toBe("2026-03-25");
    expect(toIsoDateString("03/25/2026")).toBe("2026-03-25");
    expect(toIsoDateString("05/05/2026")).toBe("2026-05-05");
  });
});
