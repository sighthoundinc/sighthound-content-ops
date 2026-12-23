// Time buckets for My Tasks. Pure calendar-day math on YYYY-MM-DD keys, so the
// result depends only on the caller's "today" key and week start.
import { addDaysToDateKey } from "@/lib/date-key";

export const TASK_TIME_GROUPS = ["overdue", "this_week", "next_week", "later", "no_date"] as const;
export type TaskTimeGroup = (typeof TASK_TIME_GROUPS)[number];

export const TASK_TIME_GROUP_LABELS: Record<TaskTimeGroup, string> = {
  overdue: "Overdue",
  this_week: "This week",
  next_week: "Next week",
  later: "Later",
  no_date: "No date",
};

/** Last day (YYYY-MM-DD) of the week containing todayKey. weekStart: 0 = Sunday. */
export function getWeekEndDateKey(todayKey: string, weekStart: number) {
  const [year, month, day] = todayKey.split("-").map(Number);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDaysToDateKey(todayKey, (weekStart + 6 - dayOfWeek + 7) % 7);
}

export function getTaskTimeGroup(
  date: string | null | undefined,
  todayKey: string,
  weekStart: number
): TaskTimeGroup {
  const dateKey = date?.slice(0, 10);
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "no_date";
  if (dateKey < todayKey) return "overdue";
  const weekEnd = getWeekEndDateKey(todayKey, weekStart);
  if (dateKey <= weekEnd) return "this_week";
  if (dateKey <= addDaysToDateKey(weekEnd, 7)) return "next_week";
  return "later";
}
