"use client";

import { hasClientCache, readClientCache, writeClientCache } from "@/lib/client-cache";
import { DialogFocusScope } from "@/components/dialog-focus-scope";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { BusyLabel, Button } from "@/components/button";
import { ConfirmationModal } from "@/components/confirmation-modal";
import { LoadErrorState } from "@/components/load-error-state";
import { DataPageHeader } from "@/components/data-page";
import { EmptyState } from "@/components/empty-state";
import { ProtectedPage } from "@/components/protected-page";
import { parseApiResponseJson, isApiFailure, getApiErrorMessage } from "@/lib/api-response";
import { createUiPermissionContract } from "@/lib/permissions/uiPermissions";
import { getUserRoles, isViewOnly } from "@/lib/roles";
import { SITES } from "@/lib/status";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { formatDateInTimezone } from "@/lib/format-date";
import { getDateKeyInTimezone } from "@/lib/calendar";
import { formatDateOnly } from "@/lib/utils";
import type { BlogIdeaRecord, BlogRecord, BlogSite, ContentKind, IdeaCommentRecord } from "@/lib/types";
import { UI_VOCAB } from "@/lib/ui-vocab";
import { useAuth } from "@/providers/auth-provider";
import { useAlerts } from "@/providers/alerts-provider";
function formatDateTime(value: string, timezone?: string | null) {
  return formatDateInTimezone(value, timezone ?? undefined, "MMM d, yyyy h:mm a");
}

const IDEAS_CACHE_KEY = "ideas:list";

const IDEA_SELECT =
  "id,title,site,description,created_by,created_at,is_converted,converted_blog_id,kind,refresh_of_blog_id,planned_date,planned_writer_id";

type WriterOption = { id: string; full_name: string };

// Optional plan for an idea: when it should publish and who should write it.
function IdeaPlanFields({
  plannedDate,
  plannedWriterId,
  writers,
  onPlannedDateChange,
  onPlannedWriterIdChange,
}: {
  plannedDate: string;
  plannedWriterId: string;
  writers: WriterOption[];
  onPlannedDateChange: (value: string) => void;
  onPlannedWriterIdChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-navy-500">Planned date (optional)</span>
        <input
          type="date"
          value={plannedDate}
          onChange={(event) => {
            onPlannedDateChange(event.target.value);
          }}
          className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-navy-500">Planned writer (optional)</span>
        <select
          value={plannedWriterId}
          onChange={(event) => {
            onPlannedWriterIdChange(event.target.value);
          }}
          className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
        >
          <option value="">Not planned</option>
          {writers.map((writer) => (
            <option key={writer.id} value={writer.id}>
              {writer.full_name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

type RefreshableBlog = Pick<BlogRecord, "id" | "title" | "site" | "live_url" | "display_published_date" | "published_at">;

export default function IdeasPage() {
  const router = useRouter();
  const { hasPermission, profile, session, user } = useAuth();
  const { showError, showSuccess } = useAlerts();
  const permissionContract = useMemo(
    () => createUiPermissionContract(hasPermission),
    [hasPermission]
  );
  const [ideas, setIdeas] = useState<BlogIdeaRecord[]>(
    () => readClientCache<BlogIdeaRecord[]>(IDEAS_CACHE_KEY) ?? []
  );
  const [isLoading, setIsLoading] = useState(() => !hasClientCache(IDEAS_CACHE_KEY));
  const [error, setError] = useState<string | null>(null);
  const [ideasLoadError, setIdeasLoadError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A ref, not state: two clicks in the same moment both see the old state.
  const submittingInFlight = useRef(false);
  const finishSubmitting = () => {
    submittingInFlight.current = false;
    setIsSubmitting(false);
  };
  const [quickIdeaTitle, setQuickIdeaTitle] = useState("");
  const [title, setTitle] = useState("");
  const [site, setSite] = useState<BlogSite>("sighthound.com");
  const [description, setDescription] = useState("");
  const [ideaKind, setIdeaKind] = useState<ContentKind>("new");
  const [refreshOf, setRefreshOf] = useState<RefreshableBlog | null>(null);
  const [blogSearch, setBlogSearch] = useState("");
  const [publishedBlogs, setPublishedBlogs] = useState<RefreshableBlog[] | null>(null);
  const [kindFilter, setKindFilter] = useState<"all" | ContentKind>("all");
  // Idea whose "Convert with AI" button is open on its Blog / Social Post choice.
  const [aiChoiceIdeaId, setAiChoiceIdeaId] = useState<string | null>(null);
  const [editingIdeaId, setEditingIdeaId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSite, setEditSite] = useState<BlogSite>("sighthound.com");
  const [editDescription, setEditDescription] = useState("");
  const [plannedDate, setPlannedDate] = useState("");
  const [plannedWriterId, setPlannedWriterId] = useState("");
  const [editPlannedDate, setEditPlannedDate] = useState("");
  const [editPlannedWriterId, setEditPlannedWriterId] = useState("");
  const [writers, setWriters] = useState<WriterOption[]>([]);
  const todayDateKey = useMemo(
    () => getDateKeyInTimezone(new Date(), profile?.timezone ?? undefined),
    [profile?.timezone]
  );
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [ideaComments, setIdeaComments] = useState<Record<string, IdeaCommentRecord[]>>({});
  const [deletingIdeaId, setDeletingIdeaId] = useState<string | null>(null);
  const [pendingDeleteIdea, setPendingDeleteIdea] = useState<BlogIdeaRecord | null>(null);

  const canCreateBlog = permissionContract.canCreateBlog;
  const isAdmin = useMemo(() => getUserRoles(profile).includes("admin"), [profile]);
  const viewOnly = isViewOnly(profile);
  const canCreateIdea = hasPermission("create_idea") && !viewOnly;
  const canCreateSocialPost = hasPermission("create_social_post") && !viewOnly;

  const loadIdeas = async () => {
    // Keep cached rows on screen while refreshing; skeleton only when empty.
    if (!hasClientCache(IDEAS_CACHE_KEY)) {
      setIsLoading(true);
    }
    setError(null);
    setIdeasLoadError(null);
    const supabase = getSupabaseBrowserClient();
    const { data, error: loadError } = await supabase
      .from("blog_ideas")
      .select(IDEA_SELECT)
      .order("created_at", { ascending: false });

    if (loadError) {
      console.error("Ideas load failed:", loadError);
      setIdeasLoadError("Couldn't load ideas. Please try again.");
      setError("Couldn't load ideas. Please try again.");
      setIsLoading(false);
      return;
    }

    setIdeas((data ?? []) as BlogIdeaRecord[]);
    setIsLoading(false);
  };

  useEffect(() => {
    void loadIdeas();
    // Names for the planned-writer picker and the idea cards.
    void getSupabaseBrowserClient()
      .from("profiles")
      .select("id,full_name")
      .eq("is_active", true)
      .order("full_name", { ascending: true })
      .then(({ data, error: writersError }) => {
        if (writersError) {
          console.error("Idea writers load failed:", writersError);
          return;
        }
        setWriters((data ?? []) as WriterOption[]);
      });
  }, []);

  useEffect(() => {
    if (ideaKind !== "refresh" || publishedBlogs) return;
    void getSupabaseBrowserClient()
      .from("blogs")
      .select("id,title,site,live_url,display_published_date,published_at")
      .eq("overall_status", "published")
      .eq("kind", "new")
      .eq("is_archived", false)
      .order("published_at", { ascending: false, nullsFirst: false })
      .then(({ data, error: blogsError }) => {
        if (blogsError) {
          console.error("Published blogs load failed:", blogsError);
          setError("Couldn't load published blogs. Please try again.");
          return;
        }
        setPublishedBlogs((data ?? []) as RefreshableBlog[]);
      });
  }, [ideaKind, publishedBlogs]);

  const blogMatches = useMemo(() => {
    const term = blogSearch.trim().toLowerCase();
    if (!publishedBlogs || !term) return [];
    return publishedBlogs
      .filter((blog) => blog.title.toLowerCase().includes(term) || (blog.live_url ?? "").toLowerCase().includes(term))
      .slice(0, 8);
  }, [blogSearch, publishedBlogs]);

  const pickRefreshOf = (blog: RefreshableBlog) => {
    setRefreshOf(blog);
    setBlogSearch("");
    setSite(blog.site);
    setTitle((previous) => previous || `Refresh: ${blog.title}`);
  };

  useEffect(() => {
    if (!isLoading && !ideasLoadError) {
      writeClientCache(IDEAS_CACHE_KEY, ideas);
    }
  }, [ideas, ideasLoadError, isLoading]);

  useEffect(() => {
    if (!error) {
      return;
    }
    showError(error);
  }, [error, showError]);

  // /ideas?focus=<id> (from search): scroll to that idea and highlight it.
  const [focusedIdeaId, setFocusedIdeaId] = useState<string | null>(null);
  const hasScrolledToFocusRef = useRef(false);
  useEffect(() => {
    setFocusedIdeaId(new URLSearchParams(window.location.search).get("focus"));
  }, []);

  const activeIdeas = useMemo(
    () =>
      ideas.filter(
        (idea) => !idea.is_converted && (kindFilter === "all" || (idea.kind ?? "new") === kindFilter)
      ),
    [ideas, kindFilter]
  );

  useEffect(() => {
    if (!focusedIdeaId || isLoading) {
      return;
    }
    const target = ideas.find((idea) => idea.id === focusedIdeaId && !idea.is_converted);
    if (target && kindFilter !== "all" && (target.kind ?? "new") !== kindFilter) {
      // The kind filter would hide it.
      setKindFilter("all");
      return;
    }
    const element = document.getElementById(`idea-${focusedIdeaId}`);
    if (element && !hasScrolledToFocusRef.current) {
      // Once only: later list changes (quick capture, edits) must not yank the page.
      hasScrolledToFocusRef.current = true;
      element.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [focusedIdeaId, ideas, isLoading, kindFilter]);

  useEffect(() => {
    if (activeIdeas.length === 0) {
      setIdeaComments({});
      return;
    }

    const loadComments = async () => {
      const supabase = getSupabaseBrowserClient();
      const { data, error: loadError } = await supabase
        .from("blog_idea_comments")
        .select("id,idea_id,comment,created_by,created_at,updated_at")
        .in(
          "idea_id",
          activeIdeas.map((idea) => idea.id)
        )
        .order("created_at", { ascending: true });

      if (loadError) {
        console.error("Idea comments load failed:", loadError);
        setError("Couldn't load idea comments. Please try again.");
        return;
      }

      const nextComments = ((data ?? []) as IdeaCommentRecord[]).reduce<
        Record<string, IdeaCommentRecord[]>
      >((acc, comment) => {
        if (!acc[comment.idea_id]) {
          acc[comment.idea_id] = [];
        }
        acc[comment.idea_id].push(comment);
        return acc;
      }, {});
      setIdeaComments(nextComments);
    };

    void loadComments();
  }, [activeIdeas]);

  const visibleCommentsByIdea = useMemo(() => {
    return activeIdeas.reduce<
      Record<string, Array<{ id: string; comment: string; created_at: string }>>
    >((acc, idea) => {
      const combined: Array<{ id: string; comment: string; created_at: string }> = [];
      const descriptionComment = idea.description?.trim();
      if (descriptionComment) {
        combined.push({
          id: `description-${idea.id}`,
          comment: descriptionComment,
          created_at: idea.created_at,
        });
      }
      for (const comment of ideaComments[idea.id] ?? []) {
        combined.push({
          id: comment.id,
          comment: comment.comment,
          created_at: comment.created_at,
        });
      }
      acc[idea.id] = combined;
      return acc;
    }, {});
  }, [activeIdeas, ideaComments]);

  const addIdea = async ({
    nextTitle,
    nextSite,
    nextDescription,
    nextRefreshOfId = null,
    nextPlannedDate = "",
    nextPlannedWriterId = "",
  }: {
    nextTitle: string;
    nextSite: BlogSite;
    nextDescription: string;
    nextRefreshOfId?: string | null;
    nextPlannedDate?: string;
    nextPlannedWriterId?: string;
  }) => {
    if (!user?.id) {
      setError("Please sign in to continue.");
      return false;
    }

    const trimmedTitle = nextTitle.trim();
    if (!trimmedTitle) {
      setError("Title is required.");
      return false;
    }

    setError(null);
    if (submittingInFlight.current) {
      return false;
    }
    submittingInFlight.current = true;
    setIsSubmitting(true);
    const supabase = getSupabaseBrowserClient();
    const { data, error: insertError } = await supabase
      .from("blog_ideas")
      .insert({
        title: trimmedTitle,
        site: nextSite,
        description: nextDescription.trim() || null,
        created_by: user.id,
        // Only sent when set, so quick capture never depends on these columns.
        ...(nextPlannedDate ? { planned_date: nextPlannedDate } : {}),
        ...(nextPlannedWriterId ? { planned_writer_id: nextPlannedWriterId } : {}),
        ...(nextRefreshOfId ? { kind: "refresh", refresh_of_blog_id: nextRefreshOfId } : {}),
      })
      .select(IDEA_SELECT)
      .single();

    if (insertError) {
      console.error("Idea insert failed:", insertError);
      setError("Couldn't create idea. Please try again.");
      finishSubmitting();
      return false;
    }

    if (data) {
      setIdeas((previous) => [data as BlogIdeaRecord, ...previous]);
      showSuccess("Idea created.");
    }
    finishSubmitting();
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (ideaKind === "refresh" && !refreshOf) {
      setError("Pick the published post to refresh.");
      return;
    }
    const didSave = await addIdea({
      nextTitle: title,
      nextSite: site,
      nextDescription: description,
      nextRefreshOfId: ideaKind === "refresh" ? refreshOf?.id : null,
      nextPlannedDate: plannedDate,
      nextPlannedWriterId: plannedWriterId,
    });
    if (!didSave) {
      return;
    }
    setTitle("");
    setSite("sighthound.com");
    setDescription("");
    setIdeaKind("new");
    setRefreshOf(null);
    setPlannedDate("");
    setPlannedWriterId("");
    setIsCreateModalOpen(false);
  };

  const handleQuickIdeaSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const didSave = await addIdea({
      nextTitle: quickIdeaTitle,
      nextSite: "sighthound.com",
      nextDescription: "",
    });
    if (!didSave) {
      return;
    }
    setQuickIdeaTitle("");
  };


  const openEditModal = (idea: BlogIdeaRecord) => {
    setEditingIdeaId(idea.id);
    setEditTitle(idea.title);
    setEditSite(idea.site);
    setEditDescription(idea.description || "");
    setEditPlannedDate(idea.planned_date ?? "");
    setEditPlannedWriterId(idea.planned_writer_id ?? "");
    setIsEditModalOpen(true);
  };

  const closeEditModal = () => {
    setIsEditModalOpen(false);
    setEditingIdeaId(null);
    setEditTitle("");
    setEditSite("sighthound.com");
    setEditDescription("");
  };

  const updateIdea = async (
    ideaId: string,
    nextTitle: string,
    nextSite: BlogSite,
    nextDescription: string,
    nextPlannedDate: string,
    nextPlannedWriterId: string
  ) => {
    const trimmedTitle = nextTitle.trim();
    if (!trimmedTitle) {
      setError("Title is required.");
      return false;
    }

    if (submittingInFlight.current) {
      return false;
    }
    submittingInFlight.current = true;
    setIsSubmitting(true);
    const supabase = getSupabaseBrowserClient();
    const { data, error: updateError } = await supabase
      .from("blog_ideas")
      .update({
        title: trimmedTitle,
        site: nextSite,
        description: nextDescription.trim() || null,
        planned_date: nextPlannedDate || null,
        planned_writer_id: nextPlannedWriterId || null,
      })
      .eq("id", ideaId)
      .select(IDEA_SELECT)
      .single();

    if (updateError) {
      console.error("Idea update failed:", updateError);
      setError("Couldn't update idea. Please try again.");
      finishSubmitting();
      return false;
    }

    if (data) {
      setIdeas((previous) =>
        previous.map((idea) => (idea.id === ideaId ? (data as BlogIdeaRecord) : idea))
      );
      showSuccess("Idea updated.");
    }
    finishSubmitting();
    return true;
  };

  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingIdeaId) return;
    const didSave = await updateIdea(
      editingIdeaId,
      editTitle,
      editSite,
      editDescription,
      editPlannedDate,
      editPlannedWriterId
    );
    if (!didSave) return;
    closeEditModal();
  };
  const handleDeleteIdea = (idea: BlogIdeaRecord) => {
    if (!session?.access_token) {
      setError("Please sign in to continue.");
      return;
    }
    if (deletingIdeaId) {
      return;
    }
    setPendingDeleteIdea(idea);
  };

  const confirmDeleteIdea = async () => {
    if (!session?.access_token || !pendingDeleteIdea) {
      setError("Please sign in to continue.");
      return;
    }
    setDeletingIdeaId(pendingDeleteIdea.id);
    const response = await fetch(`/api/ideas/${pendingDeleteIdea.id}`, {
      method: "DELETE",
      headers: {
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
      },
    });
    const payload = await parseApiResponseJson<Record<string, unknown>>(response);
    if (isApiFailure(response, payload)) {
      showError(getApiErrorMessage(payload, "Couldn't delete idea. Please try again."));
      setDeletingIdeaId(null);
      return;
    }
    setIdeas((previous) =>
      previous.filter((existingIdea) => existingIdea.id !== pendingDeleteIdea.id)
    );
    showSuccess("Idea deleted.");
    setPendingDeleteIdea(null);
    setDeletingIdeaId(null);
  };


  return (
    <ProtectedPage>
      <AppShell>
        <div className="space-y-6">
          <DataPageHeader
            title="Ideas"
            description="Capture ideas quickly, then convert them into scheduled blog assignments."
            primaryAction={
              !canCreateIdea ? null : (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setIsCreateModalOpen(true);
                  }}
                >
                  New Idea
                </Button>
              )
            }
          />

          <form
            onSubmit={handleQuickIdeaSubmit}
            className={!canCreateIdea ? "hidden" : "rounded-md border border-[color:var(--sh-gray-200)] bg-[color:var(--sh-gray)] p-3"}
          >
            <label className="block text-sm font-medium text-ink">
              Quick capture
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                value={quickIdeaTitle}
                onChange={(event) => {
                  setQuickIdeaTitle(event.target.value);
                }}
                placeholder="Add idea..."
                className="focus-field min-w-60 flex-1 rounded-md border border-[color:var(--sh-gray-200)] bg-white px-3 py-2 text-sm"
              />
              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={isSubmitting}
              >
                Save
              </Button>
            </div>
          </form>


          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="subsection-label">Active Ideas</h3>
              <label className="flex items-center gap-2 text-sm text-navy-500">
                Kind
                <select
                  value={kindFilter}
                  onChange={(event) => {
                    setKindFilter(event.target.value as "all" | ContentKind);
                  }}
                  className="focus-field rounded-md border border-[color:var(--sh-gray-200)] px-2 py-1 text-sm"
                >
                  <option value="all">All</option>
                  <option value="new">New posts</option>
                  <option value="refresh">Refreshes</option>
                </select>
              </label>
            </div>

            {isLoading ? (
              <div className="space-y-3 rounded-lg border border-[color:var(--sh-gray-200)] p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={`skeleton-idea-${i}`} className="skeleton h-20 w-full" />
                ))}
              </div>
            ) : ideasLoadError ? (
              <LoadErrorState
                description={ideasLoadError}
                onRetry={() => {
                  void loadIdeas();
                }}
              />
            ) : activeIdeas.length === 0 ? (
              <EmptyState
                icon="idea"
                title={UI_VOCAB.emptyStates.ideasTitle}
                description={UI_VOCAB.emptyStates.ideasDescription}
              />
            ) : (
              <ul className="space-y-3">
                {activeIdeas.map((idea) => (
                  <li
                    key={idea.id}
                    id={`idea-${idea.id}`}
                    className={`rounded-md border p-4 ${
                      idea.id === focusedIdeaId
                        ? "border-brand shadow-brand-focus"
                        : "border-[color:var(--sh-gray-200)]"
                    }`}
                  >
                    <h4 className="text-base font-semibold text-ink">{idea.title}</h4>
                    <p className="mt-1 text-sm text-navy-500">
                      Site: {idea.site}
                      {idea.kind === "refresh" ? (
                        <span className="ml-2 rounded-full bg-[color:var(--sh-gray)] px-2 py-0.5 text-xs font-medium text-navy-500">
                          Refresh
                        </span>
                      ) : null}
                    </p>
                    {idea.planned_date || idea.planned_writer_id ? (
                      <p className="mt-1 text-sm text-navy-500">
                        {idea.planned_date ? `Planned for ${formatDateOnly(idea.planned_date)}` : "No planned date"}
                        {idea.planned_writer_id
                          ? ` · Writer: ${
                              writers.find((writer) => writer.id === idea.planned_writer_id)?.full_name ??
                              "Inactive user"
                            }`
                          : ""}
                        {idea.planned_date && idea.planned_date < todayDateKey ? (
                          <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">
                            Past date
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                    <p className="mt-2 text-xs text-navy-500">
                      Added {formatDateTime(idea.created_at, profile?.timezone)}
                    </p>

                    {/* Comments & References Section */}
                    <div className="mt-3 border-t border-[color:var(--sh-gray-200)] pt-3">
                      <p className="text-sm font-medium text-navy-500">
                        Comments & References ({visibleCommentsByIdea[idea.id]?.length || 0})
                      </p>
                      {visibleCommentsByIdea[idea.id] &&
                      visibleCommentsByIdea[idea.id].length > 0 ? (
                        <ul className="mt-2 space-y-2 rounded-md bg-[color:var(--sh-gray)] p-3">
                          {visibleCommentsByIdea[idea.id].map((comment) => (
                            <li key={comment.id} className="border-l-2 border-[color:var(--sh-gray-200)] pl-3 text-sm">
                              <p className="text-navy-500">{comment.comment}</p>
                              <p className="mt-1 text-xs text-navy-500">
                                {formatDateTime(comment.created_at, profile?.timezone)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs text-navy-500">No comments yet.</p>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className={viewOnly ? "hidden" : "mt-3 flex flex-wrap gap-2"}>
                      {idea.created_by === user?.id || isAdmin ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            openEditModal(idea);
                          }}
                        >
                          Edit Idea
                        </Button>
                      ) : null}
                      {canCreateBlog ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            router.push(`/blogs/new?ideaId=${idea.id}`);
                          }}
                        >
                          Convert to Blog
                        </Button>
                      ) : null}
                      {canCreateSocialPost ? (
                        <Button
                          type="button"
                          variant={canCreateBlog ? "secondary" : "primary"}
                          size="sm"
                          onClick={() => {
                            router.push(`/social-posts?create=1&ideaId=${idea.id}`);
                          }}
                        >
                          Convert to Social Post
                        </Button>
                      ) : null}
                      {canCreateBlog || canCreateSocialPost ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-expanded={aiChoiceIdeaId === idea.id}
                          onClick={() => {
                            setAiChoiceIdeaId((previous) => (previous === idea.id ? null : idea.id));
                          }}
                        >
                          Convert with AI
                        </Button>
                      ) : null}
                      {aiChoiceIdeaId === idea.id && canCreateBlog ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            router.push(`/blogs/new?ideaId=${idea.id}&ai=1`);
                          }}
                        >
                          As a blog
                        </Button>
                      ) : null}
                      {aiChoiceIdeaId === idea.id && canCreateSocialPost ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            router.push(`/social-posts?create=1&ideaId=${idea.id}&ai=1`);
                          }}
                        >
                          As a social post
                        </Button>
                      ) : null}
                      {isAdmin ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="ml-auto text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          size="sm"
                          disabled={deletingIdeaId === idea.id}
                          onClick={() => {
                            void handleDeleteIdea(idea);
                          }}
                        >
                          <BusyLabel busy={deletingIdeaId === idea.id} busyText="Deleting…">Delete</BusyLabel>
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

        </div>

        {isCreateModalOpen ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="Close add idea modal"
              className="absolute inset-0 bg-ink/30"
              onClick={() => {
                if (!isSubmitting) {
                  setIsCreateModalOpen(false);
                }
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="New idea"
              className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-lg border border-[color:var(--sh-gray-200)] bg-white p-5 shadow-brand-lg"
            >
              <DialogFocusScope
                onClose={() => {
                  if (!isSubmitting) {
                    setIsCreateModalOpen(false);
                  }
                }}
              />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-ink">New Idea</h3>
                  <p className="mt-1 text-sm text-navy-500">
                    Keep it lightweight: title and site, with an optional plan, comments or references.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!isSubmitting) {
                      setIsCreateModalOpen(false);
                    }
                  }}
                >
                  Close
                </Button>
              </div>

              <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
                <fieldset className="flex gap-4 text-sm text-navy-500">
                  <legend className="sr-only">Idea type</legend>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="idea-kind"
                      checked={ideaKind === "new"}
                      onChange={() => {
                        setIdeaKind("new");
                        setRefreshOf(null);
                      }}
                    />
                    New post
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="idea-kind"
                      checked={ideaKind === "refresh"}
                      onChange={() => {
                        setIdeaKind("refresh");
                      }}
                    />
                    Refresh an existing post
                  </label>
                </fieldset>
                {ideaKind === "refresh" ? (
                  refreshOf ? (
                    <div className="rounded-md border border-[color:var(--sh-gray-200)] p-3 text-sm">
                      <p className="font-medium text-ink">{refreshOf.title}</p>
                      {refreshOf.live_url ? (
                        <a
                          href={refreshOf.live_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block break-all text-navy-500 underline"
                        >
                          {refreshOf.live_url}
                        </a>
                      ) : null}
                      <p className="mt-1 text-xs text-navy-500">
                        Published {refreshOf.display_published_date ?? refreshOf.published_at?.slice(0, 10) ?? "date unknown"}.
                        The refresh keeps this URL and date and shows an Updated line.
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setRefreshOf(null);
                        }}
                      >
                        Pick a different post
                      </Button>
                    </div>
                  ) : (
                    <label className="block">
                      <span className="mb-1 block text-sm font-medium text-navy-500">
                        Published post to refresh
                      </span>
                      <input
                        value={blogSearch}
                        onChange={(event) => {
                          setBlogSearch(event.target.value);
                        }}
                        placeholder={publishedBlogs ? "Search by title or URL" : "Loading published posts…"}
                        className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                      />
                      {blogMatches.length > 0 ? (
                        <ul className="mt-1 max-h-56 overflow-auto rounded-md border border-[color:var(--sh-gray-200)]">
                          {blogMatches.map((blog) => (
                            <li key={blog.id}>
                              <button
                                type="button"
                                className="w-full px-3 py-2 text-left text-sm hover:bg-[color:var(--sh-gray)]"
                                onClick={() => {
                                  pickRefreshOf(blog);
                                }}
                              >
                                <span className="block text-ink">{blog.title}</span>
                                <span className="block break-all text-xs text-navy-500">
                                  {blog.site} · {blog.live_url ?? "no live URL"}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : blogSearch.trim() && publishedBlogs ? (
                        <p className="mt-1 text-xs text-navy-500">No published posts match.</p>
                      ) : null}
                    </label>
                  )
                ) : null}
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">Title</span>
                  <input
                    required
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                    }}
                    className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                    maxLength={200}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">Website</span>
                  <select
                    value={site}
                    disabled={Boolean(refreshOf)}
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
                <IdeaPlanFields
                  plannedDate={plannedDate}
                  plannedWriterId={plannedWriterId}
                  writers={writers}
                  onPlannedDateChange={setPlannedDate}
                  onPlannedWriterIdChange={setPlannedWriterId}
                />
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">
                    Comments & References (optional)
                  </span>
                  <textarea
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                    }}
                    className="focus-field min-h-24 w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                    maxLength={2000}
                    placeholder="Optional comments or reference links..."
                  />
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSubmitting}
                  >
                    <BusyLabel busy={isSubmitting} busyText="Creating...">Create Idea</BusyLabel>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      if (!isSubmitting) {
                        setIsCreateModalOpen(false);
                      }
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </div>
          </div>
        ) : null}

        {isEditModalOpen ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
            <button
              type="button"
              aria-label="Close edit idea modal"
              className="absolute inset-0 bg-ink/30"
              onClick={() => {
                if (!isSubmitting) {
                  closeEditModal();
                }
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Edit idea"
              className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-lg border border-[color:var(--sh-gray-200)] bg-white p-5 shadow-brand-lg"
            >
              <DialogFocusScope
                onClose={() => {
                  if (!isSubmitting) {
                    closeEditModal();
                  }
                }}
              />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-ink">Edit Idea</h3>
                  <p className="mt-1 text-sm text-navy-500">
                    Update the title, site, plan, or comments and references before converting.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!isSubmitting) {
                      closeEditModal();
                    }
                  }}
                >
                  Close
                </Button>
              </div>

              <form className="mt-4 space-y-4" onSubmit={handleEditSubmit}>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">Title</span>
                  <input
                    required
                    value={editTitle}
                    onChange={(event) => {
                      setEditTitle(event.target.value);
                    }}
                    className="focus-field w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                    maxLength={200}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">Website</span>
                  <select
                    value={editSite}
                    onChange={(event) => {
                      setEditSite(event.target.value as BlogSite);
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
                <IdeaPlanFields
                  plannedDate={editPlannedDate}
                  plannedWriterId={editPlannedWriterId}
                  writers={writers}
                  onPlannedDateChange={setEditPlannedDate}
                  onPlannedWriterIdChange={setEditPlannedWriterId}
                />
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-navy-500">
                    Comments & References (optional)
                  </span>
                  <textarea
                    value={editDescription}
                    onChange={(event) => {
                      setEditDescription(event.target.value);
                    }}
                    className="focus-field min-h-24 w-full rounded-md border border-[color:var(--sh-gray-200)] px-3 py-2 text-sm"
                    maxLength={2000}
                    placeholder="Optional comments or reference links..."
                  />
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSubmitting}
                  >
                    <BusyLabel busy={isSubmitting} busyText="Saving...">Save Changes</BusyLabel>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      if (!isSubmitting) {
                        closeEditModal();
                      }
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </div>
          </div>
        ) : null}
        <ConfirmationModal
          isOpen={pendingDeleteIdea !== null}
          title="Delete idea?"
          description={
            pendingDeleteIdea
              ? `Are you sure you want to delete "${pendingDeleteIdea.title}"? This action cannot be undone.`
              : "This action cannot be undone."
          }
          confirmLabel="Delete idea"
          tone="danger"
          isConfirming={Boolean(pendingDeleteIdea && deletingIdeaId === pendingDeleteIdea.id)}
          onCancel={() => {
            if (!deletingIdeaId) {
              setPendingDeleteIdea(null);
            }
          }}
          onConfirm={() => {
            void confirmDeleteIdea();
          }}
        />
      </AppShell>
    </ProtectedPage>
  );
}
