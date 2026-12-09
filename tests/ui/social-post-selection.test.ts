import {
  getSelectedRowsById,
  updateSelectionById,
} from "@/components/data-table-selection";

type TestPost = {
  id: string;
  status: "draft" | "published";
};

describe("stable social-post row selection", () => {
  it("keeps selected post identities across page and filter changes", () => {
    const posts: TestPost[] = [
      { id: "post-a", status: "draft" },
      { id: "post-b", status: "published" },
      { id: "post-c", status: "draft" },
      { id: "post-d", status: "published" },
    ];
    const firstPage = posts.slice(0, 2);
    const secondPage = posts.slice(2);

    let selectedIds = updateSelectionById(
      new Set<string>(),
      [firstPage[0].id],
      true
    );
    selectedIds = updateSelectionById(
      selectedIds,
      [secondPage[0].id],
      true
    );

    const publishedFilter = posts.filter((post) => post.status === "published");
    expect(getSelectedRowsById(publishedFilter, selectedIds, (post) => post.id)).toEqual(
      []
    );
    selectedIds = updateSelectionById(
      selectedIds,
      publishedFilter.map((post) => post.id),
      false
    );
    expect(selectedIds).toEqual(new Set(["post-a", "post-c"]));

    expect(getSelectedRowsById(posts, selectedIds, (post) => post.id)).toEqual([
      posts[0],
      posts[2],
    ]);
  });
});
