import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import { authenticateRequest } from "@/lib/server-permissions";

const patchSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1).max(200),
    read: z.boolean().optional(),
    cleared: z.boolean().optional(),
  })
  .strict()
  .refine((body) => body.read !== undefined || body.cleared !== undefined, {
    message: "Nothing to change.",
  });

// Marks the caller's own bell rows read or cleared (or undoes it).
export const PATCH = withApiContract(async function PATCH(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }
  const now = new Date().toISOString();
  const { read, cleared, ids } = parsed.data;
  const { error } = await auth.context.adminClient
    .from("user_notifications")
    .update({
      ...(read === undefined ? {} : { read_at: read ? now : null }),
      ...(cleared === undefined ? {} : { cleared_at: cleared ? now : null }),
    })
    .in("id", ids)
    .eq("user_id", auth.context.userId);
  if (error) {
    console.error("Failed to update notifications:", error);
    return NextResponse.json({ error: "Couldn't update notifications." }, { status: 500 });
  }
  return NextResponse.json({ updated: ids.length });
});
