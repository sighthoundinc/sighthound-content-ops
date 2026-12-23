/** Tells the user which form values came from the idea, so they can check them. */
export function IdeaPrefillNotice({
  headline,
  notes,
  isLoading,
}: {
  headline: string | null;
  notes: string[];
  isLoading: boolean;
}) {
  if (!isLoading && !headline && notes.length === 0) return null;
  return (
    <div
      role="status"
      className="rounded-md border border-[color:var(--sh-gray-200)] bg-[color:var(--sh-gray)] px-3 py-2 text-sm text-navy-500"
    >
      {isLoading ? <p>AI is reading the idea…</p> : headline ? <p className="font-medium text-ink">{headline}</p> : null}
      {notes.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
