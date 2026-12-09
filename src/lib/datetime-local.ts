import { format } from "date-fns";

// <input type="datetime-local"> holds local wall time, so both directions must convert.
export function toDateTimeLocalInput(value: string | null | undefined) {
  const parsed = value ? new Date(value) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return "";
  }
  return format(parsed, "yyyy-MM-dd'T'HH:mm");
}

export function toIsoFromDateTimeLocalInput(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}
