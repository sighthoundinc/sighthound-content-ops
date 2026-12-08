import { resolveRefreshOf } from "@/lib/content-refresh";

const original = {
  id: "orig",
  site: "sighthound.com" as const,
  overall_status: "published" as const,
  live_url: "https://www.sighthound.com/blog/x",
  kind: "new" as const,
};

describe("resolveRefreshOf", () => {
  it("links a refresh to a published original and keeps its URL", () => {
    expect(resolveRefreshOf(original, "sighthound.com")).toEqual({
      fields: { kind: "refresh", refresh_of_blog_id: "orig", live_url: original.live_url },
    });
  });

  it.each([
    [null, undefined, "not found"],
    [{ ...original, overall_status: "writing" as const }, undefined, "published"],
    [{ ...original, kind: "refresh" as const }, undefined, "original article"],
    [original, "redactor.com", "same site"],
  ])("rejects invalid originals (%#)", (blog, site, message) => {
    const result = resolveRefreshOf(blog, site);
    expect("error" in result && result.error).toMatch(message);
  });
});
