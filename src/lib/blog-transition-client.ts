import {
  getApiErrorMessage,
  isApiFailure,
  parseApiResponseJson,
} from "@/lib/api-response";

const SAVE_FAILED = "Couldn't save changes. Please try again.";

// Browser-side call to POST /api/blogs/[id]/transition, the one place blog
// workflow rules, the publishing auto-start, notifications and the
// concurrent-edit check live. Screens must not update `blogs` directly.
export async function postBlogTransition(
  accessToken: string | null | undefined,
  blogId: string,
  updates: Record<string, unknown>
): Promise<{ blog: Record<string, unknown> } | { error: string; status?: number }> {
  if (!accessToken) {
    return { error: "Session expired. Refresh and try again." };
  }
  const response = await fetch(`/api/blogs/${blogId}/transition`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(updates),
  }).catch(() => null);
  if (!response) {
    return { error: SAVE_FAILED };
  }
  const payload = await parseApiResponseJson<{ blog?: Record<string, unknown> }>(response);
  if (isApiFailure(response, payload)) {
    return { error: getApiErrorMessage(payload, SAVE_FAILED), status: response.status };
  }
  return payload.blog && typeof payload.blog === "object"
    ? { blog: payload.blog }
    : { error: SAVE_FAILED };
}
