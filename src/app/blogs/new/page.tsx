"use client";

import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";
import { BusyLabel, buttonClass } from "@/components/button";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { DataPageBreadcrumb, DataPageHeader } from "@/components/data-page";
import { IdeaPrefillNotice } from "@/components/idea-prefill-notice";
import { ProtectedPage } from "@/components/protected-page";
import {
  getApiErrorMessage,
  isApiFailure,
  parseApiResponseJson,
} from "@/lib/api-response";
import { fetchIdeaPrefill, passedDateNote, prefillHeadline, readIdea } from "@/lib/idea-prefill";
import { formatDateOnly } from "@/lib/utils";
import { createUiPermissionContract } from "@/lib/permissions/uiPermissions";
import { SITES } from "@/lib/status";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { BlogSite, ProfileRecord } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { useAlerts } from "@/providers/alerts-provider";

// Utility: Format date as YYYY-MM-DD for input[type="date"]
function formatDateForInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}


function NewBlogPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasPermission, session, user } = useAuth();
  const { showError, showWarning } = useAlerts();
  const sourceIdeaId = searchParams.get("ideaId");
  const isAiConvert = searchParams.get("ai") === "1";
  const requestedScheduledPublishDate = searchParams.get("scheduled_publish_date");
  const [users, setUsers] = useState<ProfileRecord[]>([]);
  const [title, setTitle] = useState("");
  const [site, setSite] = useState<BlogSite>("sighthound.com");
  const [writerId, setWriterId] = useState("");
  const [publisherId, setPublisherId] = useState("");
  const [googleDocUrl, setGoogleDocUrl] = useState("");
  const [scheduledPublishDate, setScheduledPublishDate] = useState("");
  const [displayPublishDate, setDisplayPublishDate] = useState("");
  const [syncDisplayToScheduled, setSyncDisplayToScheduled] = useState(true);
  const [initialComment, setInitialComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A ref, not state: two clicks in the same moment both see the old state.
  const submittingInFlight = useRef(false);
  const finishSubmitting = () => {
    submittingInFlight.current = false;
    setIsSubmitting(false);
  };
  const [hasEdited, setHasEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefilledIdeaId, setPrefilledIdeaId] = useState<string | null>(null);
  const [refreshOfBlogId, setRefreshOfBlogId] = useState<string | null>(null);
  const [prefillNotice, setPrefillNotice] = useState<string | null>(null);
  const [ideaNotes, setIdeaNotes] = useState<string[]>([]);
  const [ideaHeadline, setIdeaHeadline] = useState<string | null>(null);
  const [isReadingIdea, setIsReadingIdea] = useState(false);
  const accessToken = session?.access_token ?? null;
  // The idea is read once; a refreshed session token must not redo it over the user's edits.
  const loadedIdeaRef = useRef<string | null>(null);
  const [convertedIdeaBlogId, setConvertedIdeaBlogId] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [lastPublisherName, setLastPublisherName] = useState<string | null>(null);
  const permissionContract = useMemo(
    () => createUiPermissionContract(hasPermission),
    [hasPermission]
  );
  const canCreateBlog = permissionContract.canCreateBlog;
  const canCreateComments = permissionContract.canCreateComment;
  const canManageWriterAssignment = permissionContract.canChangeWriterAssignment;
  const canManagePublisherAssignment = permissionContract.canChangePublisherAssignment;
  const isAdmin = canManageWriterAssignment && canManagePublisherAssignment;

  useEffect(() => {
    const loadUsers = async () => {
      const supabase = getSupabaseBrowserClient();
      const { data, error: usersError } = await supabase
        .from("profiles")
        .select("*")
        .eq("is_active", true)
        .order("full_name", { ascending: true });
      if (usersError) {
        console.error("Load users failed:", usersError);
        setError("Couldn't load team members. Please try again.");
        return;
      }
      setUsers((data ?? []) as ProfileRecord[]);
    };

    void loadUsers();
  }, []);

  useEffect(() => {
    const loadIdeaPrefill = async () => {
      if (!sourceIdeaId) {
        setPrefilledIdeaId(null);
        setPrefillNotice(null);
        setConvertedIdeaBlogId(null);
        return;
      }
      // Wait for the session and permissions: this runs once per idea.
      if (!accessToken || !canCreateBlog || loadedIdeaRef.current === sourceIdeaId) {
        return;
      }
      loadedIdeaRef.current = sourceIdeaId;

      const supabase = getSupabaseBrowserClient();
      const { data: ideaData, error: ideaError } = await supabase
        .from("blog_ideas")
        .select("id,title,site,description,is_converted,converted_blog_id,kind,refresh_of_blog_id,planned_date,planned_writer_id")
        .eq("id", sourceIdeaId)
        .maybeSingle();

      if (ideaError) {
        console.error("Idea prefill load failed:", ideaError);
        setError("Couldn't load idea details. Please try again.");
        return;
      }
      if (!ideaData) {
        setError("Idea not found.");
        return;
      }

      if (ideaData.is_converted) {
        setPrefillNotice("This idea has already been converted.");
        setConvertedIdeaBlogId(ideaData.converted_blog_id ?? null);
        setPrefilledIdeaId(null);
        return;
      }

      setTitle((previous) => previous || ideaData.title || "");
      setSite(ideaData.site as BlogSite);
      setInitialComment((previous) => previous || ideaData.description || "");
      setPrefilledIdeaId(ideaData.id);
      // Carry the idea's planned writer into the form; it stays editable before saving.
      if (ideaData.planned_writer_id && canManageWriterAssignment) {
        setWriterId(ideaData.planned_writer_id);
      }
      setRefreshOfBlogId(ideaData.kind === "refresh" ? ideaData.refresh_of_blog_id ?? null : null);
      setPrefillNotice(
        ideaData.kind === "refresh"
          ? "Refresh of a live post: it keeps the original URL and publish date. Continue assigning writer and schedule."
          : "Idea converted to blog. Continue assigning writer and schedule."
      );
      setConvertedIdeaBlogId(null);

      const today = formatDateForInput(new Date());
      const stated = readIdea(ideaData, today);
      // Empty when the idea gives no usable date: today's date would look like
      // a decision nobody made.
      // The idea's planned date wins over a date written in its text. A passed
      // planned date is left empty, like a passed date in the text.
      const planned = ideaData.planned_date as string | null;
      const plannedDate = planned && planned >= today ? planned : null;
      const planNote = plannedDate
        ? `Scheduled for ${formatDateOnly(plannedDate)}, the idea's planned date.`
        : planned
          ? passedDateNote(planned)
          : null;
      const statedDate = plannedDate ?? stated.scheduledDate ?? "";
      setScheduledPublishDate(statedDate);
      setIdeaNotes(planNote ? [planNote] : stated.dateNote ? [stated.dateNote] : []);

      if (!isAiConvert) {
        return;
      }
      setIsReadingIdea(true);
      const prefill = await fetchIdeaPrefill(ideaData.id, "blog", today, accessToken);
      setIsReadingIdea(false);
      setIdeaHeadline(prefillHeadline(prefill));
      if (!prefill) {
        return;
      }
      // Keep a date the user picked while the AI was reading.
      if (plannedDate) {
        // Keep the planned date; drop the AI's note about the date in the text.
        setIdeaNotes([planNote as string, ...prefill.notes.filter((note) => note !== stated.dateNote)]);
        return;
      }
      setScheduledPublishDate((previous) =>
        previous === statedDate ? prefill.scheduledDate ?? "" : previous
      );
      setIdeaNotes(prefill.notes);
    };

    void loadIdeaPrefill();
  }, [accessToken, canCreateBlog, canManageWriterAssignment, isAiConvert, sourceIdeaId]);

  // Initialize defaults: today's date for scheduled, sync display to scheduled, and assignments
  useEffect(() => {
    if (isInitialized) return;
    setIsInitialized(true);

    // A day picked on the Calendar wins over today.
    const initialDate =
      requestedScheduledPublishDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedScheduledPublishDate)
        ? requestedScheduledPublishDate
        : formatDateForInput(new Date());
    setScheduledPublishDate(initialDate);
    setDisplayPublishDate(initialDate);
    setSyncDisplayToScheduled(true);
    
    // Non-admin users: default writer to self (current user)
    // Admin users: leave writer blank (they'll assign explicitly)
    if (!isAdmin && user?.id) {
      setWriterId(user.id);
    }
    
    // Remember last publisher selection from localStorage
    // Validate that the saved publisher still exists in current users list
    if (typeof window !== 'undefined') {
      const savedPublisherId = localStorage.getItem('last_publisher_id');
      if (savedPublisherId && users.length > 0) {
        const savedPublisherUser = users.find((u) => u.id === savedPublisherId);
        if (savedPublisherUser) {
          setPublisherId(savedPublisherId);
          setLastPublisherName(savedPublisherUser.full_name);
        } else {
          // Saved publisher no longer exists, clear it
          localStorage.removeItem('last_publisher_id');
        }
      }
    }
  }, [isInitialized, isAdmin, requestedScheduledPublishDate, user?.id, users]);

  // Sync display date when scheduled date changes and sync is enabled
  useEffect(() => {
    if (syncDisplayToScheduled) {
      setDisplayPublishDate(scheduledPublishDate);
    }
  }, [scheduledPublishDate, syncDisplayToScheduled]);

  useEffect(() => {
    if (!error) {
      return;
    }
    showError(error);
  }, [error, showError]);


  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    if (canManageWriterAssignment && !writerId) {
      setError("Writer is required.");
      return;
    }
    if (!user?.id) {
      setError("You must be logged in.");
      return;
    }
    if (!session?.access_token) {
      setError("Session expired. Refresh and try again.");
      return;
    }

    if (submittingInFlight.current) {
      return;
    }
    submittingInFlight.current = true;
    setIsSubmitting(true);
    setError(null);
    // For blog creation, both admin and non-admin users can set display date
    // Client-side: display_published_date always has a value (never NULL)
    // Fallback: display_published_date = displayPublishDate || scheduledPublishDate || today
    const finalDisplayPublishDate = displayPublishDate || scheduledPublishDate || scheduledPublishDate;
    
    // Assignment logic:
    // - Admins can assign writer/publisher explicitly via permissions
    // - Non-admins: writer defaults to self, can optionally assign publisher
    const finalWriterId = canManageWriterAssignment 
      ? writerId || null 
      : user?.id || null; // Non-admin: default to self
    
    const finalPublisherId = canManagePublisherAssignment 
      ? publisherId || null 
      : publisherId || null; // Non-admin: allow selecting publisher if desired
    
    const payload = {
      title: title.trim(),
      slug: slugify(title),
      site,
      writer_id: finalWriterId,
      publisher_id: finalPublisherId,
      writer_status: finalWriterId ? "in_progress" : "not_started",
      publisher_status: "not_started",
      google_doc_url: googleDocUrl.trim() || null,
      scheduled_publish_date: scheduledPublishDate || null,
      display_published_date: finalDisplayPublishDate || null,
      target_publish_date: scheduledPublishDate || null,
      ...(refreshOfBlogId ? { refresh_of_blog_id: refreshOfBlogId } : {}),
    };
    const createResponse = await fetch("/api/blogs", {
      method: "POST",
      headers: {
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    }).catch(() => null);

    if (!createResponse) {
      setError("Couldn't create blog. Please try again.");
      finishSubmitting();
      return;
    }
    const supabase = getSupabaseBrowserClient();
    const createPayload = await parseApiResponseJson<Record<string, unknown>>(
      createResponse
    );
    if (isApiFailure(createResponse, createPayload)) {
      setError(getApiErrorMessage(createPayload, "Couldn't create blog. Please try again."));
      finishSubmitting();
      return;
    }

    const createdBlog =
      typeof createPayload.blog === "object" && createPayload.blog !== null
        ? (createPayload.blog as Record<string, unknown>)
        : null;
    const createdBlogId =
      createdBlog && typeof createdBlog.id === "string" ? createdBlog.id : null;
    if (!createdBlogId) {
      setError("Couldn't create blog. Please try again.");
      finishSubmitting();
      return;
    }

    // The blog now exists. From here on never strand the user on this form:
    // resubmitting would only hit "slug already exists". Continue to the new
    // blog and report anything that could not be saved alongside it.
    let followUpWarning: string | null = null;
    const trimmedInitialComment = initialComment.trim();
    if (trimmedInitialComment) {
      if (!canCreateComments) {
        followUpWarning =
          "Blog created, but you do not have permission to add comments.";
      } else {
        const commentResponse = await fetch(`/api/blogs/${createdBlogId}/comments`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${session.access_token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ comment: trimmedInitialComment }),
        }).catch(() => null);
        const commentPayload = commentResponse
          ? await parseApiResponseJson<Record<string, unknown>>(commentResponse)
          : null;
        if (!commentResponse || isApiFailure(commentResponse, commentPayload)) {
          followUpWarning =
            "Blog created, but the initial comment couldn't be saved. Add it again from the Comments section.";
        }
      }
    }

    if (prefilledIdeaId) {
      const { error: ideaUpdateError } = await supabase
        .from("blog_ideas")
        .update({
          is_converted: true,
          converted_blog_id: createdBlogId,
        })
        .eq("id", prefilledIdeaId)
        .eq("is_converted", false);

      if (ideaUpdateError) {
        console.warn("Blog was created, but idea conversion flag failed:", ideaUpdateError);
      }
    }

    if (followUpWarning) {
      showWarning(followUpWarning);
    }
    setHasEdited(false);
    finishSubmitting();
    router.push(`/blogs/${createdBlogId}`);
  };

  return (
    <ProtectedPage requiredPermissions={["create_blog"]}>
      <AppShell>
        <div className="max-w-3xl space-y-6">
          <DataPageBreadcrumb
            items={[
              { label: "Dashboard", href: "/dashboard" },
              { label: "Blogs", href: "/blogs" },
              { label: "New Blog" },
            ]}
          />
          <DataPageHeader
            title="New Blog"
            description="Create a new blog assignment for Sighthound or Redactor."
          />

          <UnsavedChangesGuard isDirty={hasEdited && !isSubmitting} />
          <form
            className="space-y-5"
            onSubmit={handleSubmit}
            onChange={() => {
              setHasEdited(true);
            }}
          >
            {prefillNotice ? (
              <div
                className={`rounded-md border px-3 py-2 text-sm ${
                  convertedIdeaBlogId
                    ? "border-amber-200 bg-amber-50 text-amber-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                <p>{prefillNotice}</p>
                {convertedIdeaBlogId ? (
                  <Link
                    href={`/blogs/${convertedIdeaBlogId}`}
                    className="mt-1 inline-flex font-medium underline"
                  >
                    View Blog
                  </Link>
                ) : null}
              </div>
            ) : null}
            <IdeaPrefillNotice headline={ideaHeadline} notes={ideaNotes} isLoading={isReadingIdea} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-500">
                Title
              </span>
              <input
                required
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
                className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-navy-500">
                  Site
                </span>
                <select
                  value={site}
                  onChange={(event) => {
                    setSite(event.target.value as BlogSite);
                  }}
                  className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                >
                  {SITES.map((nextSite) => (
                    <option key={nextSite} value={nextSite}>
                      {nextSite}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-navy-500">
                  Scheduled Publish Date
                </span>
                <input
                  type="date"
                  value={scheduledPublishDate}
                  onChange={(event) => {
                    setScheduledPublishDate(event.target.value);
                  }}
                  className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="block">
              <div className="mb-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={syncDisplayToScheduled}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSyncDisplayToScheduled(checked);
                    if (checked && scheduledPublishDate) {
                      setDisplayPublishDate(scheduledPublishDate);
                    }
                  }}
                  className="rounded border-[color:var(--sh-gray-200)]"
                />
                <span className="text-sm font-medium text-navy-500">
                  Same as Scheduled Publish Date
                </span>
              </div>
              <span className="mb-1 block text-sm font-medium text-navy-500">
                Display Publish Date
              </span>
              <input
                type="date"
                value={displayPublishDate}
                disabled={syncDisplayToScheduled}
                onChange={(event) => {
                  setDisplayPublishDate(event.target.value);
                }}
                className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-blurple-50 disabled:text-navy-500"
              />
            </label>

            {/* Assignment section: admins can assign both, non-admins can select writer (defaults to self) */}
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-navy-500">
                  Writer
                </span>
                <select
                  required={canManageWriterAssignment}
                  value={writerId}
                  onChange={(event) => {
                    setWriterId(event.target.value);
                  }}
                  className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                >
                  <option value="">Select writer</option>
                  {users.map((nextUser) => (
                    <option key={nextUser.id} value={nextUser.id}>
                      {nextUser.full_name} ({nextUser.role})
                    </option>
                  ))}
                </select>
                {!canManageWriterAssignment && writerId && (
                  <p className="mt-1 text-xs text-navy-500">
                    Defaults to you, but you can select another writer if needed.
                  </p>
                )}
              </label>

              <label className="block">
                <span className="mb-1 flex items-center gap-2">
                  <span className="block text-sm font-medium text-navy-500">
                    Publisher
                  </span>
                  {lastPublisherName && (
                    <span className="text-xs text-navy-500">
                      (Last used: {lastPublisherName})
                    </span>
                  )}
                </span>
                <select
                  disabled={!canManagePublisherAssignment}
                  value={publisherId}
                  onChange={(event) => {
                    const newPublisherId = event.target.value;
                    setPublisherId(newPublisherId);
                    // Save selection to localStorage if not empty
                    if (newPublisherId && typeof window !== 'undefined') {
                      localStorage.setItem('last_publisher_id', newPublisherId);
                      // Update the last used name for UI
                      const selectedUser = users.find((u) => u.id === newPublisherId);
                      if (selectedUser) {
                        setLastPublisherName(selectedUser.full_name);
                      }
                    } else if (!newPublisherId && typeof window !== 'undefined') {
                      // Clear if unassigned
                      localStorage.removeItem('last_publisher_id');
                      setLastPublisherName(null);
                    }
                  }}
                  className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {users.map((nextUser) => (
                    <option key={nextUser.id} value={nextUser.id}>
                      {nextUser.full_name} ({nextUser.role})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-500">
                Google Doc URL
              </span>
              <input
                type="url"
                value={googleDocUrl}
                onChange={(event) => {
                  setGoogleDocUrl(event.target.value);
                }}
                className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                placeholder="https://docs.google.com/..."
              />
            </label>

            <section className="rounded-md border border-[color:var(--sh-gray-200)] bg-[color:var(--sh-gray)] p-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-navy-500">
                Comments
              </h3>
              <p className="mt-1 text-xs text-navy-500">
                Optional comment to start discussion before writing or publishing.
              </p>
              <textarea
                disabled={!canCreateComments}
                value={initialComment}
                onChange={(event) => {
                  setInitialComment(event.target.value);
                }}
                className="focus-field mt-3 min-h-20 w-full rounded-md border border-[color:var(--sh-gray-200)] bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-blurple-50 disabled:text-navy-500"
                placeholder="Add an initial comment..."
                maxLength={2000}
              />
              {!canCreateComments ? (
                <p className="mt-2 text-xs text-navy-500">
                  You do not have permission to add comments.
                </p>
              ) : null}
            </section>


            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className={buttonClass({ variant: "primary", size: "md" })}
              >
                <BusyLabel busy={isSubmitting} busyText="Creating...">Create Blog</BusyLabel>
              </button>
              <button
                type="button"
                className="rounded-md border border-[color:var(--sh-gray-200)] px-4 py-2 text-sm font-medium text-navy-500 hover:bg-blurple-50"
                onClick={() => {
                  router.push("/blogs");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </AppShell>
    </ProtectedPage>
  );
}

export default function NewBlogPage() {
  return (
    <Suspense fallback={null}>
      <NewBlogPageContent />
    </Suspense>
  );
}
