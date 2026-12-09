import { getBlogActualPublishTimestamp } from "@/lib/blog-schema";

// The tile and the rows it opens must use the same publish moment: a blog
// whose display date is old but that went live yesterday counts as recent.
describe("published-last-7-days rule", () => {
  it("uses when the blog actually went live, not its display date", () => {
    expect(
      getBlogActualPublishTimestamp({
        actual_published_at: "2026-12-08T10:00:00.000Z",
        published_at: "2025-01-01T00:00:00.000Z",
      })
    ).toBe("2026-12-08T10:00:00.000Z");
  });

  it("falls back to published_at, then to nothing", () => {
    expect(
      getBlogActualPublishTimestamp({ actual_published_at: null, published_at: "2026-12-01T00:00:00.000Z" })
    ).toBe("2026-12-01T00:00:00.000Z");
    expect(getBlogActualPublishTimestamp({ actual_published_at: null, published_at: null })).toBeNull();
  });
});
