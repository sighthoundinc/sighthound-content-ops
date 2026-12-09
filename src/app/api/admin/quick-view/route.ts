import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getUserRoles } from "@/lib/roles";
import { authenticateRequest } from "@/lib/server-permissions";
import { withApiContract } from "@/lib/api-contract";
import { recordQuickViewEvent } from "@/lib/access-logging";

const quickViewSchema = z.object({
  targetUserId: z.string().uuid(),
});

export const POST = withApiContract(async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const callerRoles = getUserRoles(auth.context.profile);
    if (!callerRoles.includes("admin")) {
      return NextResponse.json(
        { error: "Only admins can start quick-view mode." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = quickViewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
        { status: 400 }
      );
    }

    const { targetUserId } = parsed.data;
    if (targetUserId === auth.context.userId) {
      return NextResponse.json(
        { error: "Select a different user to quick-view as." },
        { status: 400 }
      );
    }

    const adminClient = auth.context.adminClient;
    const { data: targetProfile, error: targetProfileError } = await adminClient
      .from("profiles")
      .select("id,email,full_name,display_name,role,user_roles,is_active")
      .eq("id", targetUserId)
      .maybeSingle();
    if (targetProfileError) {
      console.error("Failed to load target profile for quick-view:", targetProfileError);
      return NextResponse.json({ error: "Failed to load target user. Please try again." }, { status: 400 });
    }
    if (!targetProfile || !targetProfile.is_active) {
      return NextResponse.json(
        { error: "Target user not found or inactive." },
        { status: 404 }
      );
    }

    const targetRoles = getUserRoles(targetProfile);
    if (targetRoles.includes("admin")) {
      return NextResponse.json(
        { error: "Quick-view supports non-admin users only." },
        { status: 400 }
      );
    }

    // The record comes first: no record, no quick view.
    const recorded = await recordQuickViewEvent(adminClient, auth.context.userId, {
      action: "start",
      target_user_id: targetProfile.id,
      target_email: targetProfile.email,
    });
    if (!recorded) {
      return NextResponse.json(
        { error: "Could not record the quick view, so it was not started." },
        { status: 500 }
      );
    }

    const { data: generatedLinkData, error: generateLinkError } =
      await adminClient.auth.admin.generateLink({
        type: "magiclink",
        email: targetProfile.email,
        options: {
          redirectTo: `${request.nextUrl.origin}/tasks?action=action_required`,
        },
      });

    if (generateLinkError) {
      console.error("Failed to generate quick-view link:", generateLinkError);
      return NextResponse.json({ error: "Failed to generate quick-view session. Please try again." }, { status: 400 });
    }

    const tokenHash = generatedLinkData.properties?.hashed_token;
    if (!tokenHash) {
      return NextResponse.json(
        { error: "Unable to generate quick-view token." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      tokenHash,
      targetUserId: targetProfile.id,
      targetDisplayName:
        targetProfile.display_name || targetProfile.full_name || targetProfile.email,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Unexpected server error" },
      { status: 500 }
    );
  }
});

/** The admin is back in their own session; record the end of the quick view. */
export const DELETE = withApiContract(async function DELETE(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!getUserRoles(auth.context.profile).includes("admin")) {
      return NextResponse.json(
        { error: "Only admins can end quick-view mode." },
        { status: 403 }
      );
    }
    const parsed = quickViewSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    await recordQuickViewEvent(auth.context.adminClient, auth.context.userId, {
      action: "end",
      target_user_id: parsed.data.targetUserId,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
  }
});
