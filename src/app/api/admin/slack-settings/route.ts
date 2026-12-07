import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import { getUserRoles } from "@/lib/roles";
import { authenticateRequest } from "@/lib/server-permissions";
import { loadSlackSettings } from "@/lib/slack-events";

const hour = z.number().int().min(0).max(23).nullable();
const settingsSchema = z
  .object({
    events: z.record(z.string(), z.boolean()),
    comments: z.enum(["full", "short"]),
    quietStart: hour,
    quietEnd: hour,
  })
  .strict();

async function requireAdmin(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) return auth;
  if (!getUserRoles(auth.context.profile).includes("admin")) {
    return { error: "Only admins can change Slack alerts.", status: 403 };
  }
  return auth;
}

export const GET = withApiContract(async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ settings: await loadSlackSettings(auth.context.adminClient) });
});

export const PUT = withApiContract(async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid Slack settings." }, { status: 400 });
  }
  const { data, error } = await auth.context.adminClient
    .from("app_settings")
    // Upsert: production has no app_settings row yet.
    .upsert({ id: 1, slack_settings: parsed.data }, { onConflict: "id" })
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("Failed to save Slack settings:", error);
    return NextResponse.json(
      { error: "Couldn't save Slack settings. Check the database migration is applied." },
      { status: 500 }
    );
  }
  return NextResponse.json({ settings: parsed.data });
});
