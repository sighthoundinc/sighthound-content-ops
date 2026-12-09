import { createAdminClient, createAnonServerClient } from "@/lib/supabase/server";

export type AccessEventType = "login" | "dashboard_visit";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Log an access event (login or dashboard visit) for the owner of a session
 * token. The user id comes from the verified token, never from the caller.
 * Called server-side only.
 */
export async function logAccessEvent(
  accessToken: string,
  eventType: AccessEventType
): Promise<void> {
  const { data } = await createAnonServerClient().auth.getUser(accessToken);
  const userId = data.user?.id;
  if (!userId) {
    return;
  }
  try {
    const adminClient = createAdminClient();

    // Checked before the insert so this login does not count as an earlier one.
    const isFirstLogin =
      eventType === "login" ? await hasNoEarlierLogin(adminClient, userId) : false;

    const { error } = await adminClient.from("access_logs").insert({
      user_id: userId,
      event_type: eventType,
      created_at: new Date().toISOString(),
    });

    if (error) {
      console.error(`Failed to log ${eventType} event:`, error);
    } else if (isFirstLogin) {
      await notifyAdminsOfNewViewer(adminClient, userId);
    }
  } catch (err) {
    console.error(`Error logging access event:`, err);
    // Don't throw - logging failures should not break auth or page load
  }
}

async function hasNoEarlierLogin(adminClient: AdminClient, userId: string) {
  const { count, error } = await adminClient
    .from("access_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("event_type", "login");
  return !error && count === 0;
}

/**
 * A new account starts as a read-only viewer, so tell the admins on that
 * person's first sign-in. Accounts an admin created or imported are never
 * viewers, and imported placeholders never sign in, so neither triggers this.
 */
async function notifyAdminsOfNewViewer(adminClient: AdminClient, userId: string) {
  try {
    const { data: person } = await adminClient
      .from("profiles")
      .select("full_name,email,role,user_roles")
      .eq("id", userId)
      .maybeSingle();
    const roles: string[] = person?.user_roles?.length ? person.user_roles : [person?.role];
    if (!person || !roles.every((role) => role === "viewer")) return;

    const { data: admins } = await adminClient
      .from("profiles")
      .select("id")
      .eq("is_active", true)
      .or("role.eq.admin,user_roles.cs.{admin}");
    const rows = (admins ?? []).map((admin) => ({
      user_id: admin.id,
      type: "awaiting_action",
      title: "New team member needs a role",
      message: `${person.full_name || person.email} signed in and can only read until you give them a role.`,
      href: "/settings",
    }));
    if (rows.length === 0) return;
    const { error } = await adminClient.from("user_notifications").insert(rows);
    if (error) console.warn("[notifyAdminsOfNewViewer] failed", error.message);
  } catch (error) {
    console.warn("[notifyAdminsOfNewViewer] failed", error);
  }
}

/**
 * Record an admin starting or ending "view as team member". Resolves to false
 * when the record could not be written, so the caller can refuse to start.
 */
export async function recordQuickViewEvent(
  adminClient: AdminClient,
  adminUserId: string,
  details: { action: "start" | "end"; target_user_id: string; target_email?: string }
) {
  const { error } = await adminClient.from("access_logs").insert({
    user_id: adminUserId,
    event_type: "quick_view",
    details,
  });
  if (error) console.error("Failed to record quick view:", error);
  return !error;
}
