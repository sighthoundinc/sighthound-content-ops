"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/button";
import { getApiErrorMessage, isApiFailure, parseApiResponseJson } from "@/lib/api-response";
import { useAlerts } from "@/providers/alerts-provider";
import { useAuth } from "@/providers/auth-provider";

export function SlackMuteButton({ contentId }: { contentId: string }) {
  const { session } = useAuth();
  const { showSuccess, showError } = useAlerts();
  const [muted, setMuted] = useState<boolean | null>(null);
  const [mutedBy, setMutedBy] = useState<string | null>(null);
  const token = session?.access_token;

  useEffect(() => {
    if (!token) return;
    void fetch(`/api/slack/mute?contentId=${contentId}`, {
      headers: { authorization: `Bearer ${token}` },
    })
      .then((response) => response.json())
      .then((body) => {
        setMuted(body?.available ? Boolean(body.muted) : null);
        setMutedBy(body?.mutedBy ?? null);
      })
      .catch(() => setMuted(null));
  }, [contentId, token]);

  if (muted === null) return null;

  const toggle = async () => {
    const response = await fetch("/api/slack/mute", {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ contentId, muted: !muted }),
    }).catch(() => null);
    if (!response) {
      showError("Couldn't update Slack alerts.");
      return;
    }
    const body = await parseApiResponseJson<Record<string, unknown>>(response);
    if (isApiFailure(response, body)) {
      showError(getApiErrorMessage(body, "Couldn't update Slack alerts."));
      return;
    }
    setMuted(!muted);
    setMutedBy(null);
    showSuccess(muted ? "Slack alerts on for this item." : "Slack alerts muted for this item.");
  };

  return (
    <>
      {muted && mutedBy ? (
        <span className="text-sm text-navy-500">Muted by {mutedBy}</span>
      ) : null}
      <Button variant="secondary" size="sm" onClick={() => void toggle()} aria-pressed={muted}>
        {muted ? "Unmute Slack" : "Mute Slack"}
      </Button>
    </>
  );
}
