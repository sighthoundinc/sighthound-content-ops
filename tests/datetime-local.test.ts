import { toDateTimeLocalInput, toIsoFromDateTimeLocalInput } from "@/lib/datetime-local";

// Run with TZ=Asia/Karachi (or America/Los_Angeles): under UTC the old bug is invisible.
describe("actual publish time round trip", () => {
  it(`keeps the stored instant (TZ=${process.env.TZ ?? "system"})`, () => {
    const stored = "2026-11-29T22:16:00+00:00";
    const saved = toIsoFromDateTimeLocalInput(toDateTimeLocalInput(stored));
    expect(saved).toBe("2026-11-29T22:16:00.000Z");
  });
});
