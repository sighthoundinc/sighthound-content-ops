import { NextRequest } from "next/server";

import { PATCH } from "@/app/api/blogs/route";
import { emitWorkflowSlackEvent } from "@/lib/server-slack-emitter";
import { authenticateRequest } from "@/lib/server-permissions";
import { buildMessage } from "../supabase/functions/slack-notify/message.mjs";

const BLOG_A = "00000000-0000-4000-8000-00000000000a";
const BLOG_B = "00000000-0000-4000-8000-00000000000b";
const BLOG_C = "00000000-0000-4000-8000-00000000000c";

const transitionBodies: unknown[] = [];
jest.mock("@/app/api/blogs/[id]/transition/route", () => ({
  POST: jest.fn(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    transitionBodies.push(await request.json());
    if (id.endsWith("c")) {
      return Response.json({ error: "Permission denied for writer status transition" }, { status: 403 });
    }
    return Response.json({ blog: { id, title: `Blog ${id.slice(-1)}`, site: "redactor.com" } });
  }),
}));
jest.mock("@/lib/server-slack-emitter", () => ({ emitWorkflowSlackEvent: jest.fn() }));
jest.mock("@/lib/server-permissions", () => ({
  ...jest.requireActual("@/lib/server-permissions"),
  authenticateRequest: jest.fn(),
}));

function bulk(body: unknown) {
  return PATCH(
    new NextRequest("http://localhost/api/blogs", {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: "Bearer token" },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  transitionBodies.length = 0;
  jest.mocked(authenticateRequest).mockResolvedValue({
    context: {
      userId: "actor",
      profile: { role: "admin" },
      // Enough of the client for "who held these blogs before".
      adminClient: { from: () => ({ select: () => ({ in: async () => ({ data: [] }) }) }) },
    },
  } as unknown as Awaited<ReturnType<typeof authenticateRequest>>);
});

describe("bulk blog edit", () => {
  it("runs each blog with its own Slack posts off and sends one summary", async () => {
    const response = await bulk({
      blog_ids: [BLOG_A, BLOG_B, BLOG_C],
      changes: { writer_status: "completed" },
    });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.updated).toEqual([BLOG_A, BLOG_B]);
    expect(body.failed).toEqual([{ id: BLOG_C, error: "Permission denied for writer status transition" }]);
    expect(transitionBodies).toEqual(
      Array(3).fill({ writer_status: "completed", notify: false })
    );
    expect(emitWorkflowSlackEvent).toHaveBeenCalledTimes(1);
    expect(jest.mocked(emitWorkflowSlackEvent).mock.calls[0][1]).toMatchObject({
      eventType: "blogs_bulk_updated",
      title: "2 blogs updated",
      itemTitles: ["Blog a", "Blog b"],
      changeSummary: "writing: completed",
    });
  });

  it("sends nothing to Slack when no blog was updated", async () => {
    const response = await bulk({ blog_ids: [BLOG_C], changes: { writer_status: "completed" } });
    expect(response.status).toBe(400);
    expect(emitWorkflowSlackEvent).not.toHaveBeenCalled();
  });

  it("refuses an empty change set", async () => {
    const response = await bulk({ blog_ids: [BLOG_A], changes: {} });
    expect(response.status).toBe(400);
    expect(transitionBodies).toEqual([]);
  });
});

describe("bulk Slack message", () => {
  it("lists the blogs and links to the Blogs list", () => {
    const text = buildMessage({
      eventType: "blogs_bulk_updated",
      blogId: BLOG_A,
      title: "12 blogs updated",
      site: "redactor.com",
      actorName: "Haris Rana",
      changeSummary: "writing: completed",
      itemTitles: Array.from({ length: 12 }, (_, index) => `Post ${index + 1}`),
    });
    const lines = text.split("\n");
    expect(lines[0]).toBe("[Blog] [RED] *12 blogs updated*");
    expect(lines[1]).toBe("Bulk update — writing: completed");
    expect(lines[2]).toBe("By Haris Rana");
    expect(lines[3]).toBe("• Post 1");
    expect(lines).toContain("…and 2 more");
    expect(lines[lines.length - 1]).toBe("<https://sighthound-content-ops.vercel.app/blogs|[Open blogs]>");
  });
});
