// Tells the server an item was saved directly from the browser, so its Slack
// card can be rewritten. Fire and forget: a failure only leaves the card stale.
export function refreshSlackCardFromBrowser(accessToken: string | undefined, contentId: string) {
  if (!accessToken) return;
  void fetch("/api/slack/cards", {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ contentId }),
  }).catch(() => undefined);
}
