import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import { authenticateRequest } from "@/lib/server-permissions";

const muteSchema = z.object({ contentId: z.string().uuid(), muted: z.boolean() }).strict();

export const GET = withApiContract(async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const contentId = z.string().uuid().safeParse(request.nextUrl.searchParams.get("contentId"));
  if (!contentId.success) {
    return NextResponse.json({ error: "contentId is required." }, { status: 400 });
  }
  const { data, error } = await auth.context.adminClient
    .from("slack_items")
    .select("muted")
    .eq("content_id", contentId.data)
    .maybeSingle();
  // available=false hides the control until the migration is applied.
  return NextResponse.json({ muted: Boolean(data?.muted), available: !error });
});

// Mute is team-wide (one shared channel); view-only accounts are blocked by
// authenticateRequest.
export const PUT = withApiContract(async function PUT(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = muteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const { error } = await auth.context.adminClient.from("slack_items").upsert(
    { content_id: parsed.data.contentId, muted: parsed.data.muted },
    { onConflict: "content_id" }
  );
  if (error) {
    console.error("Failed to save Slack mute:", error);
    return NextResponse.json({ error: "Couldn't update Slack alerts." }, { status: 500 });
  }
  return NextResponse.json({ muted: parsed.data.muted });
});
