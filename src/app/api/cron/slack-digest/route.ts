import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { withApiContract } from "@/lib/api-contract";
import { getCurrentDateIso, getOverdueUpdatedAtCutoffIso } from "@/lib/overdue-window";
import { emitWorkflowSlackEvent } from "@/lib/server-slack-emitter";
import { createAdminClient } from "@/lib/supabase/server";

function isCronRequest(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

// Vercel cron (see vercel.json). Once a day, so no per-item cooldown is needed.
export const GET = withApiContract(async function GET(request: NextRequest) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const adminClient = createAdminClient();
  const today = getCurrentDateIso();

  const [blogs, review, publish] = await Promise.all([
    adminClient
      .from("blogs")
      .select("title")
      .eq("is_archived", false)
      .neq("publisher_status", "completed")
      .lt("scheduled_publish_date", today)
      .order("scheduled_publish_date", { ascending: false }),
    adminClient
      .from("social_posts")
      .select("title")
      .eq("status", "in_review")
      .lte("updated_at", getOverdueUpdatedAtCutoffIso()),
    adminClient
      .from("social_posts")
      .select("title")
      .eq("status", "ready_to_publish")
      .lt("scheduled_date", today),
  ]);
  const failed = blogs.error ?? review.error ?? publish.error;
  if (failed) {
    console.error("Failed to load overdue work:", failed);
    return NextResponse.json({ error: "Failed to load overdue work." }, { status: 500 });
  }

  const items = [
    ...(blogs.data ?? []).map((row) => `Blog past its publish date: ${row.title}`),
    ...(review.data ?? []).map((row) => `Social post waiting on review: ${row.title}`),
    ...(publish.data ?? []).map((row) => `Social post past its date: ${row.title}`),
  ];
  if (items.length > 0) {
    await emitWorkflowSlackEvent(adminClient, {
      eventType: "overdue_digest",
      title: `${items.length} overdue item${items.length === 1 ? "" : "s"}`,
      site: "sighthound.com",
      itemTitles: items,
    });
  }
  return NextResponse.json({ overdue: items.length });
});
