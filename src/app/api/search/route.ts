/**
 * GET /api/search?q=... — global cross-entity search scaffold.
 *
 * Returns grouped results for blogs, social posts, and ideas using the
 * existing permission-gated admin client pattern. Visibility filtering
 * follows the caller's `view_*` permissions to stay aligned with the
 * UI's read scope.
 *
 * Behaviour:
 *  - Empty query returns most recently updated items per group (created ideas
 *    are ordered by their creation time because they have no updated_at field).
 *  - Query is case-insensitive partial match on title columns.
 *  - Max 10 rows per group to keep response fast (<250ms p50 budget).
 */

import { NextRequest, NextResponse } from "next/server";

import { authenticateRequest, hasPermission } from "@/lib/server-permissions";
import {
  buildSearchPatterns,
  pickResults,
  scoreTitle,
  type SearchCandidate,
} from "@/lib/global-search";
import type { createAdminClient } from "@/lib/supabase/server";

type SearchResult = {
  id: string;
  title: string;
  kind: "blog" | "social" | "idea";
  site: string | null;
  href: string;
  statusLabel?: string | null;
  /** Ideas only: the idea has become a blog (href opens that blog). */
  converted?: boolean;
};

// Fetch more than we show: results are re-ranked and mixed across kinds.
const FETCH_PER_GROUP = 60;
const EMPTY_RESPONSE: { query: string; results: SearchResult[] } = {
  query: "",
  results: [],
};

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    // Never answer an auth failure with an empty 200: the palette would
    // render it as "no matches" and hide the real problem from the user.
    return NextResponse.json(
      { ...EMPTY_RESPONSE, success: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  const { adminClient } = auth.context;

  const patterns = buildSearchPatterns(query);
  const tasks: Array<Promise<Array<Record<string, unknown>> | null>> = [];
  const kinds: Array<SearchResult["kind"]> = [];

  if (hasPermission(auth.context, "view_dashboard")) {
    kinds.push("blog");
    tasks.push(
      searchTable(adminClient, "blogs", {
        patterns,
        columns: "id,title,site,overall_status,updated_at",
        orderColumn: "updated_at",
      })
    );
  }
  if (hasPermission(auth.context, "view_social_posts")) {
    kinds.push("social");
    tasks.push(
      searchTable(adminClient, "social_posts", {
        patterns,
        columns: "id,title,status,updated_at",
        orderColumn: "updated_at",
      })
    );
  }
  if (hasPermission(auth.context, "view_ideas")) {
    kinds.push("idea");
    tasks.push(
      searchTable(adminClient, "blog_ideas", {
        patterns,
        columns: "id,title,site,created_at,is_converted,converted_blog_id",
        orderColumn: "created_at",
      })
    );
  }

  const grouped = await Promise.all(tasks);
  // A failed read must not look like "no matches".
  if (grouped.length > 0 && grouped.every((rows) => rows === null)) {
    return NextResponse.json(
      { ...EMPTY_RESPONSE, query, success: false, error: "Search failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const candidates: Array<SearchCandidate<SearchResult>> = [];
  grouped.forEach((rows, index) => {
    const kind = kinds[index];
    if (!kind || !rows) {
      return;
    }
    const mapped =
      kind === "blog"
        ? mapBlogResults(rows)
        : kind === "social"
          ? mapSocialResults(rows)
          : mapIdeaResults(rows);
    // The mappers skip rows without an id, so match rows back up by id.
    const rowById = new Map(rows.map((row) => [String(row.id ?? ""), row]));
    for (const value of mapped) {
      const row = rowById.get(value.id);
      const stamp = Date.parse(String(row?.updated_at ?? row?.created_at ?? ""));
      candidates.push({
        kind,
        // With no query everything ties, so recency decides.
        score: query ? scoreTitle(value.title, query) : 0,
        ts: Number.isNaN(stamp) ? 0 : stamp,
        value,
      });
    }
  });

  return NextResponse.json(
    { query, results: pickResults(candidates) },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

type AdminClient = ReturnType<typeof createAdminClient>;

/** Returns null when the read failed, so the caller can tell that from "no matches". */
async function searchTable(
  supabase: AdminClient,
  table: string,
  options: { patterns: string[]; columns: string; orderColumn: string }
): Promise<Array<Record<string, unknown>> | null> {
  try {
    // One chained ilike per word, so every word must appear in the title.
    let builder = supabase.from(table).select(options.columns);
    for (const pattern of options.patterns) {
      builder = builder.ilike("title", pattern);
    }
    const { data, error } = await builder
      .order(options.orderColumn, { ascending: false })
      .limit(FETCH_PER_GROUP);
    if (error) {
      console.warn(`global search ${table} failed`, error);
      return null;
    }
    return Array.isArray(data)
      ? (data as unknown as Array<Record<string, unknown>>)
      : [];
  } catch (error) {
    console.warn(`global search ${table} failed`, error);
    return null;
  }
}

function mapBlogResults(
  rows: Array<Record<string, unknown>>
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const row of rows) {
    const id = String(row.id ?? "");
    if (!id) {
      continue;
    }
    results.push({
      id,
      title: String(row.title ?? "Untitled"),
      kind: "blog",
      site: typeof row.site === "string" ? row.site : null,
      statusLabel:
        typeof row.overall_status === "string" ? row.overall_status : null,
      href: `/blogs/${id}`,
    });
  }
  return results;
}

function mapSocialResults(
  rows: Array<Record<string, unknown>>
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const row of rows) {
    const id = String(row.id ?? "");
    if (!id) {
      continue;
    }
    results.push({
      id,
      title: String(row.title ?? "Untitled"),
      kind: "social",
      site: null,
      statusLabel: typeof row.status === "string" ? row.status : null,
      href: `/social-posts/${id}`,
    });
  }
  return results;
}

function mapIdeaResults(
  rows: Array<Record<string, unknown>>
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const row of rows) {
    const id = String(row.id ?? "");
    if (!id) {
      continue;
    }
    const convertedBlogId =
      row.is_converted === true && typeof row.converted_blog_id === "string"
        ? row.converted_blog_id
        : null;
    results.push({
      id,
      title: String(row.title ?? "Untitled"),
      kind: "idea",
      site: typeof row.site === "string" ? row.site : null,
      // A converted idea no longer shows on the Ideas page: open its blog.
      converted: convertedBlogId !== null,
      href: convertedBlogId ? `/blogs/${convertedBlogId}` : `/ideas?focus=${id}`,
    });
  }
  return results;
}
