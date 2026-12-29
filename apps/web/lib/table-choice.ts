/**
 * Which table a new order should use after the table list reloads.
 * With `keep`, the current table stays even when somebody else has taken it, and the screen
 * shows a warning instead. Without it (nothing started yet) the first free table is suggested.
 */
export function chooseTable(
  tables: { tableNumber: string; status: string }[],
  current: string,
  keep: boolean,
): string {
  if (current && (keep || tables.some((t) => t.tableNumber === current && t.status === 'AVAILABLE'))) {
    return current;
  }
  return tables.find((t) => t.status === 'AVAILABLE')?.tableNumber || current;
}
