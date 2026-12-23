import { NextRequest } from "next/server";

import { POST } from "@/app/api/ideas/[id]/prefill/route";
import { askGeminiForIdeaValues, groundIdeaValues } from "@/app/api/ai/utils/idea-prefill-ai";
import { readIdea } from "@/lib/idea-prefill";
import { authenticateRequest, hasPermission } from "@/lib/server-permissions";

jest.mock("@/lib/server-permissions", () => ({
  authenticateRequest: jest.fn(),
  hasPermission: jest.fn(),
}));
jest.mock("@/app/api/ai/utils/telemetry", () => ({ recordAskAIEvent: jest.fn() }));

const TODAY = "2026-12-24";
const redactor = (description: string | null) =>
  readIdea({ description, site: "redactor.com" }, TODAY);

describe("reading what an idea states", () => {
  it("takes the date from the 'Scheduled date:' line, in the formats ideas use", () => {
    for (const line of ["Thu 7 Jan 2027", "7 January 2027", "January 7, 2027", "2027-01-07"]) {
      expect(redactor(`• Intent: x\n\nScheduled date: ${line}`).scheduledDate).toBe("2027-01-07");
    }
    expect(redactor("Scheduled date: 24 Dec 2026").scheduledDate).toBe(TODAY);
  });

  it("leaves a passed date empty and says so", () => {
    const result = redactor("Scheduled date: Thu 13 Aug 2026");
    expect(result.scheduledDate).toBeNull();
    expect(result.dateNote).toContain("Aug 13, 2026, which has passed");
  });

  it("keeps a warning written after the date", () => {
    const result = redactor("Scheduled date: Thu 7 Jan 2027 (blocked until Product confirms claims)");
    expect(result.scheduledDate).toBe("2027-01-07");
    expect(result.dateNote).toContain("blocked until Product confirms claims");
  });

  it("does not pick up a date from a 'Not scheduled' reason or from loose text", () => {
    const marked = redactor("Not scheduled: already covered by the 20 Aug 2027 live post");
    expect(marked).toMatchObject({ scheduledDate: null, dateStated: true });
    expect(redactor("Mention the rule change of 3 Mar 2027.")).toMatchObject({ scheduledDate: null, dateStated: false });
    expect(redactor("Scheduled date: 31 Feb 2027")).toMatchObject({ scheduledDate: null, dateStated: false });
    expect(redactor(null)).toMatchObject({ scheduledDate: null, dateNote: null });
  });

  it("reads the product named first, else the site's", () => {
    const sighthound = (description: string) => readIdea({ description, site: "sighthound.com" }, TODAY).product;
    expect(sighthound("•  Product: Sighthound Retriever, powered by ALPR+")).toBe("alpr_plus");
    expect(sighthound("Product: ALPR+ (primary), Compute (edge detection), Redactor (downstream)")).toBe("alpr_plus");
    expect(sighthound("Product alignment\nALPR+, Redactor, Compute Camera\n\nSuggested angle")).toBe("alpr_plus");
    expect(sighthound("Mentions Redactor in passing")).toBeNull();
    expect(redactor("no product line").product).toBe("redactor");
  });
});

describe("grounding the model's values", () => {
  const text = "Publish in mid-January, before the webinar. About Redactor. Post it on LinkedIn.";

  it("keeps values whose quote is in the idea and drops the rest", () => {
    expect(
      groundIdeaValues(
        {
          scheduledDate: { value: "2027-01-15", quote: "mid-January,  before the webinar" },
          product: { value: "redactor", quote: "a sentence that is not there" },
          type: { value: "carousel", quote: "best as a carousel" },
          platforms: { value: ["linkedin", "myspace"], quote: "Post it on LinkedIn" },
        },
        text
      )
    ).toEqual({
      scheduledDate: { value: "2027-01-15", quote: "mid-January,  before the webinar" },
      product: null,
      type: null, // a recommendation, not something the idea says
      platforms: ["linkedin"],
    });
  });

  it("drops impossible dates, unknown types and malformed output", () => {
    expect(
      groundIdeaValues({ scheduledDate: { value: "2027-02-31", quote: "mid-January" }, type: { value: "poem", quote: "About Redactor" } }, text)
    ).toEqual({ scheduledDate: null, product: null, type: null, platforms: [] });
    expect(groundIdeaValues({ platforms: "linkedin" }, text)).toBeNull();
  });
});

describe("POST /api/ideas/[id]/prefill", () => {
  const realFetch = global.fetch;
  const idea = {
    id: "i-1",
    title: "Webinar recap",
    site: "redactor.com",
    description: "Publish in mid-January, before the webinar.",
  };
  const tables: Record<string, unknown[]> = {
    blog_idea_comments: [],
  };

  function query(table: string) {
    const builder: Record<string, unknown> = {
      maybeSingle: async () => ({ data: idea, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: tables[table], error: null }),
    };
    for (const method of ["select", "eq", "order", "limit"]) builder[method] = () => builder;
    return builder;
  }
  const call = async (body: unknown) => {
    const response = await POST(
      new NextRequest("http://localhost/api/ideas/i-1/prefill", { method: "POST", body: JSON.stringify(body) }),
      { params: Promise.resolve({ id: "i-1" }) }
    );
    return { status: response.status, body: await response.json() };
  };
  const gemini = (status: number, value: unknown) => {
    const mock = jest.fn(
      async () =>
        new Response(
          JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] } : value),
          { status }
        )
    );
    global.fetch = mock as unknown as typeof fetch;
    return mock;
  };

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.mocked(hasPermission).mockReturnValue(true);
    jest.mocked(authenticateRequest).mockResolvedValue({
      context: {
        userId: "u-1",
        profile: { role: "admin", user_roles: ["admin"] },
        adminClient: { from: query },
      },
    } as unknown as Awaited<ReturnType<typeof authenticateRequest>>);
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
    jest.restoreAllMocks();
  });

  it("fills a loosely worded date from the model", async () => {
    gemini(200, { scheduledDate: { value: "2027-01-15", quote: "mid-January, before the webinar" } });
    const { status, body } = await call({ target: "blog", today: TODAY });
    expect(status).toBe(200);
    expect(body.prefill).toMatchObject({ source: "gemini", scheduledDate: "2027-01-15" });
    expect(body.prefill.notes.join(" ")).toContain("mid-January, before the webinar");
  });

  it("falls back to the idea's own text when credits are depleted, without a second call", async () => {
    const fetchMock = gemini(402, { error: { code: 402 } });
    const { status, body } = await call({ target: "social_post", today: TODAY });
    expect(status).toBe(200);
    expect(body.prefill).toMatchObject({ source: "deterministic", product: "redactor", scheduledDate: null, type: null });
    expect(body.prefill.fallbackReason).toContain("billing");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses people who can't create the target, before calling the model", async () => {
    const fetchMock = gemini(200, {});
    jest.mocked(hasPermission).mockImplementation((_context, key) => key !== "create_blog");
    expect((await call({ target: "blog", today: TODAY })).status).toBe(403);
    expect((await call({ target: "page", today: TODAY })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports unconfigured instead of calling the model without a key", async () => {
    delete process.env.GEMINI_API_KEY;
    expect(await askGeminiForIdeaValues("x", TODAY)).toEqual({ ok: false, reason: "unconfigured" });
  });
});
