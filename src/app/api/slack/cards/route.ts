import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import { authenticateRequest } from "@/lib/server-permissions";
import { refreshSlackCard } from "@/lib/server-slack-emitter";

const bodySchema = z.object({ contentId: z.string().uuid() }).strict();

// Brings an item's first Slack message up to date after the browser saved an
// edit directly. Only ever updates that message; never posts.
export const POST = withApiContract(async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const { contentId } = parsed.data;
  const { adminClient } = auth.context;
  const [blog, post] = await Promise.all([
    adminClient.from("blogs").select("title,site").eq("id", contentId).maybeSingle(),
    adminClient.from("social_posts").select("title,product").eq("id", contentId).maybeSingle(),
  ]);
  if (blog.data) {
    await refreshSlackCard(adminClient, {
      kind: "blog",
      id: contentId,
      title: blog.data.title,
      site: blog.data.site,
    });
  } else if (post.data) {
    await refreshSlackCard(adminClient, {
      kind: "social",
      id: contentId,
      title: post.data.title,
      site: post.data.product ?? "general_company",
    });
  } else {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  return NextResponse.json({ refreshed: true });
});
