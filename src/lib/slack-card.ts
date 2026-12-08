// The facts shown on an item's first Slack message (its thread root).
import {
  PUBLISHER_STATUS_LABELS,
  SOCIAL_POST_PRODUCT_LABELS,
  SOCIAL_POST_STATUS_LABELS,
  WRITER_STATUS_LABELS,
} from "@/lib/status";
import type { createAdminClient } from "@/lib/supabase/server";

type AdminClient = ReturnType<typeof createAdminClient>;
type Row = Record<string, string | string[] | null>;

export async function loadSlackCard(
  adminClient: AdminClient,
  kind: "blog" | "social",
  id: string
) {
  try {
    const { data } = await adminClient
      .from(kind === "blog" ? "blogs" : "social_posts")
      .select(
        kind === "blog"
          ? "writer_status,publisher_status,scheduled_publish_date,writer_id,publisher_id,created_by"
          : "status,product,platforms,scheduled_date,worker_user_id,reviewer_user_id,created_by"
      )
      .eq("id", id)
      .maybeSingle();
    if (!data) return undefined;
    const row = data as unknown as Row;

    const roles: Array<[string, string]> =
      kind === "blog"
        ? [["Writer", "writer_id"], ["Publisher", "publisher_id"], ["Created by", "created_by"]]
        : [["Assigned to", "worker_user_id"], ["Reviewer", "reviewer_user_id"], ["Created by", "created_by"]];
    const ids = roles.map(([, column]) => row[column]).filter(Boolean) as string[];
    const { data: profiles } = await adminClient.from("profiles").select("id,full_name").in("id", ids);
    const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

    const label = (labels: Record<string, string>, value: unknown) =>
      labels[String(value)] ?? String(value ?? "");
    const status =
      kind === "social"
        ? label(SOCIAL_POST_STATUS_LABELS, row.status)
        : row.publisher_status === "completed"
          ? "Published"
          : row.writer_status === "completed" && row.publisher_status !== "not_started"
            ? label(PUBLISHER_STATUS_LABELS, row.publisher_status)
            : label(WRITER_STATUS_LABELS, row.writer_status);

    return {
      status,
      people: roles.map(([role, column]) => [
        role,
        names.get(row[column] as string) ?? "Not assigned",
      ]),
      date: (kind === "blog" ? row.scheduled_publish_date : row.scheduled_date) as string | null,
      product: kind === "social" ? label(SOCIAL_POST_PRODUCT_LABELS, row.product) : undefined,
      platforms: Array.isArray(row.platforms) ? row.platforms : undefined,
    };
  } catch (error) {
    console.warn("[loadSlackCard] failed", error);
    return undefined;
  }
}
