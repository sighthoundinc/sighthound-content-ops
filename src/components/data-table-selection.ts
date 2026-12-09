/** Returns a copied selection set with the supplied visible row IDs selected or deselected. */
export function updateSelectionById(
  selectedIds: ReadonlySet<string>,
  rowIds: readonly string[],
  selected: boolean
): Set<string> {
  const nextSelection = new Set(selectedIds);
  for (const rowId of rowIds) {
    if (selected) {
      nextSelection.add(rowId);
    } else {
      nextSelection.delete(rowId);
    }
  }
  return nextSelection;
}

/** Returns rows whose stable IDs are selected, ignoring IDs absent from the row source. */
export function getSelectedRowsById<TData>(
  rows: readonly TData[],
  selectedIds: ReadonlySet<string>,
  getRowId: (row: TData) => string
): TData[] {
  return rows.filter((row) => selectedIds.has(getRowId(row)));
}
