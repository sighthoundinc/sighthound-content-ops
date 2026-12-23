import { getTaskTimeGroup, getWeekEndDateKey, TASK_TIME_GROUPS } from "@/lib/task-time-groups";

// 2026-12-23 is a Wednesday.
const TODAY = "2026-12-23";

describe("getTaskTimeGroup", () => {
  it("uses the week start to find the end of the week", () => {
    expect(getWeekEndDateKey(TODAY, 1)).toBe("2026-12-27"); // Mon-Sun
    expect(getWeekEndDateKey(TODAY, 0)).toBe("2026-12-26"); // Sun-Sat
    expect(getWeekEndDateKey("2026-12-27", 1)).toBe("2026-12-27"); // Sunday is the last day
    expect(getWeekEndDateKey("2026-12-27", 0)).toBe("2027-01-02"); // Sunday is the first day
  });

  it.each([
    ["2026-12-22", "overdue"],
    ["2026-12-23", "this_week"],
    ["2026-12-27", "this_week"],
    ["2026-12-28", "next_week"],
    ["2027-01-03", "next_week"],
    ["2027-01-04", "later"],
    [null, "no_date"],
    ["", "no_date"],
    ["not a date", "no_date"],
  ])("puts %s in %s (Monday start)", (date, group) => {
    expect(getTaskTimeGroup(date, TODAY, 1)).toBe(group);
  });

  it("reads the calendar day of a midnight-UTC timestamp without shifting it", () => {
    expect(getTaskTimeGroup("2026-12-23T00:00:00.000Z", TODAY, 1)).toBe("this_week");
    expect(getTaskTimeGroup("2026-12-22T00:00:00.000Z", TODAY, 1)).toBe("overdue");
  });

  it("puts every item in exactly one group, and the groups add up to the total", () => {
    const dates = [null, ...Array.from({ length: 60 }, (_, i) => `2026-12-${String((i % 28) + 1).padStart(2, "0")}`), "2027-03-01"];
    for (const weekStart of [0, 1, 6]) {
      const counts = Object.fromEntries(TASK_TIME_GROUPS.map((group) => [group, 0]));
      for (const date of dates) counts[getTaskTimeGroup(date, TODAY, weekStart)] += 1;
      expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(dates.length);
    }
  });
});
