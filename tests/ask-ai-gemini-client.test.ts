import { extractContextSync } from "@/app/api/ai/utils/context-extractor";
import { validateAIRequest } from "@/app/api/ai/models";
import {
  getGeminiGuidance,
  getLastGeminiFailure,
} from "@/app/api/ai/utils/gemini-client";

const context = extractContextSync(
  { entityType: "blog", entityId: "b-1", userId: "u-1", userRole: "writer" },
  { status: "writing", fields: {}, ownerId: "u-1" }
);
const input = {
  prompt: "Why is this stuck?",
  context,
  blockers: [],
  qualityIssues: [],
  nextSteps: [],
  canProceed: true,
};

describe("Gemini client", () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.ASK_AI_FALLBACK_MODEL;
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
    jest.restoreAllMocks();
  });

  it("reports depleted credits when Google answers 402, without retrying", async () => {
    const fetchMock = jest.fn(
      async () => new Response('{"error":{"code":402}}', { status: 402 })
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    expect(await getGeminiGuidance(input)).toBeNull();
    expect(getLastGeminiFailure()).toBe("credits_depleted");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends earlier turns before the fresh snapshot so follow-ups have context", async () => {
    const fetchMock = jest.fn<Promise<Response>, [string, { body: string }]>(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: '{"intent":"people","answer":"Sara approved it."}' }] } },
            ],
          }),
          { status: 200 }
        )
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await getGeminiGuidance({
      ...input,
      prompt: "And who approved it?",
      history: [{ prompt: "Why is this stuck?", answer: "It is waiting on review." }],
    });

    expect(result?.answer).toBe("Sara approved it.");
    const contents = JSON.parse(fetchMock.mock.calls[0][1].body).contents;
    expect(contents.map((c: { role: string }) => c.role)).toEqual(["user", "model", "user"]);
    expect(contents[0].parts[0].text).toBe("Why is this stuck?");
    expect(contents[1].parts[0].text).toContain("It is waiting on review.");
    expect(contents[2].parts[0].text).toContain("And who approved it?");
    expect(contents[2].parts[0].text).toContain("follow-up");
  });
});

describe("Ask AI request history validation", () => {
  const base = { entityType: "workspace", userId: "u-1", userRole: "writer", prompt: "And then?" };
  const turn = { prompt: "What is late?", answer: "Two posts." };

  it("accepts a short, well-formed history", () => {
    expect(validateAIRequest({ ...base, history: [turn, turn] }).valid).toBe(true);
  });

  it("rejects too many turns, oversized answers and malformed turns", () => {
    expect(validateAIRequest({ ...base, history: new Array(5).fill(turn) }).valid).toBe(false);
    expect(
      validateAIRequest({ ...base, history: [{ ...turn, answer: "a".repeat(1201) }] }).valid
    ).toBe(false);
    expect(validateAIRequest({ ...base, history: [{ prompt: "x" }] }).valid).toBe(false);
    expect(validateAIRequest({ ...base, history: "nope" }).valid).toBe(false);
  });
});
