"use client";

import { useEffect, useState } from "react";

import { BusyLabel, Button } from "@/components/button";
import { getApiErrorMessage, isApiFailure, parseApiResponseJson } from "@/lib/api-response";
import { isSlackAlertEnabled, SLACK_ALERTS, type SlackSettings } from "@/lib/slack-events";
import { useAlerts } from "@/providers/alerts-provider";
import { useAuth } from "@/providers/auth-provider";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function SlackAlertsForm() {
  const { session } = useAuth();
  const { showSuccess, showError } = useAlerts();
  const [settings, setSettings] = useState<SlackSettings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const token = session?.access_token;

  useEffect(() => {
    if (!token) return;
    void fetch("/api/admin/slack-settings", { headers: { authorization: `Bearer ${token}` } })
      .then((response) => response.json())
      .then((body) => setSettings(body?.settings ?? null))
      .catch(() => setSettings(null));
  }, [token]);

  if (!settings) return null;

  const save = async () => {
    setIsSaving(true);
    const response = await fetch("/api/admin/slack-settings", {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        events: Object.fromEntries(
          SLACK_ALERTS.map((alert) => [alert.key, isSlackAlertEnabled(settings, alert.key)])
        ),
        comments: settings.comments ?? "full",
        quietStart: settings.quietStart ?? null,
        quietEnd: settings.quietEnd ?? null,
      }),
    }).catch(() => null);
    setIsSaving(false);
    if (!response) {
      showError("Couldn't save Slack alerts.");
      return;
    }
    const body = await parseApiResponseJson<Record<string, unknown>>(response);
    if (isApiFailure(response, body)) {
      showError(getApiErrorMessage(body, "Couldn't save Slack alerts."));
      return;
    }
    showSuccess("Slack alerts saved.");
  };

  const hourSelect = (key: "quietStart" | "quietEnd", label: string) => (
    <label className="flex items-center gap-2">
      {label}
      <select
        className="rounded-md border border-[color:var(--sh-gray-200)] px-2 py-1"
        value={settings[key] ?? ""}
        onChange={(event) =>
          setSettings({
            ...settings,
            [key]: event.target.value === "" ? null : Number(event.target.value),
          })
        }
      >
        <option value="">Off</option>
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {String(hour).padStart(2, "0")}:00
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="rounded-lg border border-[color:var(--sh-gray-200)] p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-navy-500">
        Slack Channel Alerts
      </h3>
      <p className="mt-1 text-sm text-navy-500">
        What posts to the team channel. Applies to everyone.
      </p>
      <div className="mt-4 grid gap-2 text-sm text-ink md:grid-cols-2">
        {SLACK_ALERTS.map((alert) => (
          <label key={alert.key} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isSlackAlertEnabled(settings, alert.key)}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  events: { ...settings.events, [alert.key]: event.target.checked },
                })
              }
            />
            {alert.label}
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-ink">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={(settings.comments ?? "full") === "full"}
            onChange={(event) =>
              setSettings({ ...settings, comments: event.target.checked ? "full" : "short" })
            }
          />
          Include comment text
        </label>
        {hourSelect("quietStart", "Quiet from")}
        {hourSelect("quietEnd", "to")}
        <span className="text-xs text-navy-500">
          Workspace timezone. Quiet-hour alerts are sent when the window ends.
        </span>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" size="md" onClick={() => void save()} disabled={isSaving}>
          <BusyLabel busy={isSaving} busyText="Saving...">Save Slack Alerts</BusyLabel>
        </Button>
      </div>
    </section>
  );
}
