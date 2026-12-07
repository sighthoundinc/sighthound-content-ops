import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import { getUserRoles, isViewOnly } from "@/lib/roles";
import {
  authenticateRequest,
  type AuthenticatedRequestContext,
} from "@/lib/server-permissions";

const muteSchema = z.object({ contentId: z.string().uuid(), muted: z.boolean() }).strict();

// Mute silences an item for the whole team, so only admins and the people on
// that item may change it.
async function canMute(context: AuthenticatedRequestContext, contentId: string) {
  if (isViewOnly(context.profile)) return false;
  if (getUserRoles(context.profile).includes("admin")) return true;
  const [blog, post] = await Promise.all([
    context.adminClient
      .from("blogs")
      .select("writer_id,publisher_id,created_by")
      .eq("id", contentId)
      .maybeSingle(),
    context.adminClient
      .from("social_posts")
      .select("worker_user_id,reviewer_user_id,created_by")
      .eq("id", contentId)
      .maybeSingle(),
  ]);
  return [blog.data, post.data].some(
    (row) => row && Object.values(row).includes(context.userId)
  );
}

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
    .select("muted,mute_changed_by")
    .eq("content_id", contentId.data)
    .maybeSingle();
  // available=false hides the control: not migrated yet, or not yours to mute.
  const available = !error && (await canMute(auth.context, contentId.data));
  let mutedBy: string | null = null;
  if (data?.muted && data.mute_changed_by) {
    const { data: profile } = await auth.context.adminClient
      .from("profiles")
      .select("full_name")
      .eq("id", data.mute_changed_by)
      .maybeSingle();
    mutedBy = profile?.full_name ?? null;
  }
  return NextResponse.json({ muted: Boolean(data?.muted), mutedBy, available });
});

export const PUT = withApiContract(async function PUT(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = muteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!(await canMute(auth.context, parsed.data.contentId))) {
    return NextResponse.json(
      { error: "Only admins or people assigned to this item can mute its Slack alerts." },
      { status: 403 }
    );
  }
  const { error } = await auth.context.adminClient.from("slack_items").upsert(
    {
      content_id: parsed.data.contentId,
      muted: parsed.data.muted,
      mute_changed_by: auth.context.userId,
      mute_changed_at: new Date().toISOString(),
    },
    { onConflict: "content_id" }
  );
  if (error) {
    console.error("Failed to save Slack mute:", error);
    return NextResponse.json({ error: "Couldn't update Slack alerts." }, { status: 500 });
  }
  console.info("Slack alerts mute changed", {
    contentId: parsed.data.contentId,
    muted: parsed.data.muted,
    userId: auth.context.userId,
  });
  return NextResponse.json({ muted: parsed.data.muted });
});
