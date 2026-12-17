// Spreadsheet-style moving between price boxes: Tab goes across a row (browser default),
// Enter or ↓ goes to the same box on the next row, ↑ to the row above.
// Inputs need data-col="…" and must sit inside an element with data-grid.
export function gridKeyDown(e) {
  const down = e.key === "Enter" || e.key === "ArrowDown";
  const up = e.key === "ArrowUp";
  if (!down && !up) return;
  const col = e.currentTarget.dataset.col;
  const grid = e.currentTarget.closest("[data-grid]");
  if (!col || !grid) return;
  const cells = [...grid.querySelectorAll(`input[data-col="${col}"]:not([disabled])`)];
  const i = cells.indexOf(e.currentTarget);
  const next = cells[down ? i + 1 : i - 1];
  if (next) {
    e.preventDefault();
    next.focus();
    next.select();
  }
}

export const selectOnFocus = (e) => e.currentTarget.select();
