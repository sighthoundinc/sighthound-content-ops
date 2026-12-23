/**
 * Reads what an idea's description already states (date, product) so the
 * convert forms can fill it in without AI. Shared by the forms and by
 * POST /api/ideas/[id]/prefill, where it is also the fallback for the model.
 */
import { isApiFailure, parseApiResponseJson } from "@/lib/api-response";
import { formatDateOnly } from "@/lib/utils";
import type { BlogSite, SocialPlatform, SocialPostProduct, SocialPostType } from "@/lib/types";

export type IdeaPrefillTarget = "blog" | "social_post";

export interface IdeaRulesPrefill {
  /** YYYY-MM-DD, only when it is today or later. */
  scheduledDate: string | null;
  /** Shown to the user: where the date came from, or why it was left empty. */
  dateNote: string | null;
  /** The idea states its schedule outright, so the model may not override it. */
  dateStated: boolean;
  product: SocialPostProduct | null;
}

/** Response of POST /api/ideas/[id]/prefill. */
export interface IdeaPrefillResult extends IdeaRulesPrefill {
  type: SocialPostType | null;
  platforms: SocialPlatform[];
  /** One line per filled field, for the "check these" box. */
  notes: string[];
  source: "gemini" | "deterministic";
  fallbackReason?: string;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Real calendar date as YYYY-MM-DD, or null (rejects 31 Feb and the like). */
export function toDateKey(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

/** Reads "Thu 7 Jan 2027", "January 7, 2027" or "2027-01-07". */
function parseStatedDate(value: string): string | null {
  const iso = value.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return toDateKey(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dayFirst = value.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})\b/i);
  const monthFirst = value.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
  const [day, month, year] = dayFirst
    ? [dayFirst[1], dayFirst[2], dayFirst[3]]
    : monthFirst
      ? [monthFirst[2], monthFirst[1], monthFirst[3]]
      : [];
  if (!day || !month || !year) return null;
  const monthIndex = MONTHS.indexOf(month.slice(0, 3).toLowerCase());
  return monthIndex < 0 ? null : toDateKey(Number(year), monthIndex + 1, Number(day));
}

/** Value of a "Label: value" line, allowing a leading bullet. */
function readLine(text: string, label: string): string | null {
  return text.match(new RegExp(`^[\\s•*-]*${label}:[ \\t]*(.+)$`, "im"))?.[1]?.trim() ?? null;
}

const PRODUCT_WORDS: Array<[SocialPostProduct, RegExp]> = [
  ["redactor", /redactor/i],
  ["alpr_plus", /alpr|retriever/i],
  ["hardware", /hardware|compute/i],
];

/** The product named first on the "Product:" line, else Redactor for redactor.com ideas. */
function readProduct(text: string, site: BlogSite): SocialPostProduct | null {
  // Older ideas use a "Product alignment" heading with the value on the next line.
  const line = readLine(text, "product") ?? text.match(/^product alignment[ \t]*\n(.+)$/im)?.[1];
  if (line) {
    const named = PRODUCT_WORDS.map(([product, words]) => ({ product, at: line.search(words) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (named) return named.product;
  }
  return site === "redactor.com" ? "redactor" : null;
}

export function passedDateNote(date: string): string {
  return `The idea said ${formatDateOnly(date)}, which has passed. Pick a new date.`;
}

export function readIdea(
  idea: { description: string | null; site: BlogSite },
  today: string
): IdeaRulesPrefill {
  const text = idea.description ?? "";
  const product = readProduct(text, idea.site);

  const notScheduled = readLine(text, "not scheduled");
  if (notScheduled) {
    return {
      scheduledDate: null,
      dateNote: `The idea is marked not scheduled: ${notScheduled}`,
      dateStated: true,
      product,
    };
  }
  // Only the "Scheduled date:" line counts: other dates in the text are often about something else.
  const dateLine = readLine(text, "scheduled date") ?? "";
  const date = parseStatedDate(dateLine);
  if (!date) return { scheduledDate: null, dateNote: null, dateStated: false, product };
  // "(blocked until Product confirms claims)" after the date is a warning people must see.
  const remark = dateLine.match(/\((.+)\)\s*$/)?.[1];
  const passed = date < today;
  const note = passed ? passedDateNote(date) : `Scheduled for ${formatDateOnly(date)}, from the idea.`;
  return {
    scheduledDate: passed ? null : date,
    dateNote: remark ? `${note} The idea also says: ${remark}.` : note,
    dateStated: true,
    product,
  };
}

/** Browser helper for "Convert with AI". Null means it couldn't be reached. */
export async function fetchIdeaPrefill(
  ideaId: string,
  target: IdeaPrefillTarget,
  today: string,
  accessToken: string
): Promise<IdeaPrefillResult | null> {
  const response = await fetch(`/api/ideas/${ideaId}/prefill`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ target, today }),
  }).catch(() => null);
  if (!response) return null;
  const payload = await parseApiResponseJson<Record<string, unknown>>(response);
  if (isApiFailure(response, payload) || !payload.prefill) return null;
  return payload.prefill as IdeaPrefillResult;
}

/** First line of the notes box after an AI convert. */
export function prefillHeadline(prefill: IdeaPrefillResult | null): string {
  if (prefill?.source === "gemini") return "AI read the idea. Check what it filled in, and add the rest:";
  return `AI isn’t available right now${
    prefill?.fallbackReason ? ` (${prefill.fallbackReason})` : ""
  }, so only what the idea states was filled in:`;
}
