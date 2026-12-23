import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { describeGeminiFailure } from "@/app/api/ai/utils/gemini-client";
import { askGeminiForIdeaValues } from "@/app/api/ai/utils/idea-prefill-ai";
import { checkRateLimit } from "@/app/api/ai/utils/rate-limiter";
import { recordAskAIEvent } from "@/app/api/ai/utils/telemetry";
import { withApiContract } from "@/lib/api-contract";
import { passedDateNote, readIdea, type IdeaPrefillResult } from "@/lib/idea-prefill";
import { getUserRoles } from "@/lib/roles";
import { authenticateRequest, hasPermission } from "@/lib/server-permissions";
import { SOCIAL_PLATFORM_LABELS, SOCIAL_POST_PRODUCT_LABELS, SOCIAL_POST_TYPE_LABELS } from "@/lib/status";
import { formatDateOnly } from "@/lib/utils";

const payloadSchema = z
  .object({
    target: z.enum(["blog", "social_post"]),
    /** The user's local date, so "has passed" matches the form they are looking at. */
    today: z.string().date(),
  })
  .strict();

/**
 * Suggests form values for converting an idea. Saves nothing: the user reviews
 * the form and creates the record. Falls back to what the idea's text states
 * when the model is unavailable.
 */
export const POST = withApiContract(async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "target (blog or social_post) and today (YYYY-MM-DD) are required" }, { status: 400 });
  }
  const { target, today } = parsed.data;
  if (
    !hasPermission(auth.context, "view_ideas") ||
    !hasPermission(auth.context, target === "blog" ? "create_blog" : "create_social_post")
  ) {
    return NextResponse.json({ error: "Permission denied" }, { status: 403 });
  }

  const { adminClient, profile, userId } = auth.context;
  const rate = checkRateLimit(userId, getUserRoles(profile).includes("admin"));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many AI requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const { id } = await params;
  const [{ data: idea, error: ideaError }, { data: comments }] = await Promise.all([
    adminClient.from("blog_ideas").select("id,title,site,description").eq("id", id).maybeSingle(),
    adminClient
      .from("blog_idea_comments")
      .select("comment")
      .eq("idea_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (ideaError) {
    console.error("[POST /api/ideas/[id]/prefill] idea load failed", ideaError);
    return NextResponse.json({ error: "Couldn't load the idea. Please try again." }, { status: 500 });
  }
  if (!idea) {
    return NextResponse.json({ error: "Idea not found" }, { status: 404 });
  }

  const stated = readIdea(idea, today);
  const ideaText = [idea.title, idea.description, ...(comments ?? []).map((row) => row.comment)]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 8000);

  const ai = await askGeminiForIdeaValues(ideaText, today);

  const result: IdeaPrefillResult = {
    ...stated,
    type: null,
    platforms: [],
    notes: [],
    source: ai.ok ? "gemini" : "deterministic",
    ...(ai.ok ? {} : { fallbackReason: describeGeminiFailure(ai.reason) }),
  };

  if (ai.ok) {
    const { scheduledDate, product, type, platforms } = ai.values;
    // An outright "Scheduled date:" / "Not scheduled:" line beats the model's reading.
    if (!stated.dateStated && scheduledDate) {
      const passed = scheduledDate.value < today;
      result.scheduledDate = passed ? null : scheduledDate.value;
      result.dateNote = passed
        ? passedDateNote(scheduledDate.value)
        : `Scheduled for ${formatDateOnly(scheduledDate.value)}, read from “${scheduledDate.quote}”.`;
    }
    if (product) result.product = product.value;
    if (target === "social_post") {
      result.type = type;
      result.platforms = platforms;
    }
  }

  if (result.dateNote) result.notes.push(result.dateNote);
  if (target === "social_post") {
    if (result.product) result.notes.push(`Product: ${SOCIAL_POST_PRODUCT_LABELS[result.product]}.`);
    if (result.type) result.notes.push(`Type: ${SOCIAL_POST_TYPE_LABELS[result.type]}.`);
    if (result.platforms.length > 0) {
      const names = result.platforms.map((platform) => SOCIAL_PLATFORM_LABELS[platform]).join(", ");
      result.notes.push(`Platforms: ${names}.`);
    }
  }

  recordAskAIEvent({
    userId,
    entityType: "idea",
    entityId: id,
    intent: "idea_prefill",
    responseSource: result.source,
    model: ai.ok ? ai.model : null,
    latencyMs: Date.now() - startedAt,
    hadError: false,
    cached: false,
  });

  return NextResponse.json({ prefill: result });
});
