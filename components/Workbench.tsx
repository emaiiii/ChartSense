// Workbench — presentational two-pane split (LeetCode-style layout, dark theme).
// Left = chart (kept isolated so a future charting-lib swap stays local to the
// caller's `left` node); right = work area. CSS-only responsive: side-by-side on
// wide screens, stacked under the media breakpoint. No JS resize logic.

import type { ReactNode } from 'react';

interface WorkbenchProps {
  left: ReactNode;
  right: ReactNode;
}

export default function Workbench({ left, right }: WorkbenchProps) {
  return (
    <div className="workbench">
      <section className="workbench-pane workbench-pane--left">{left}</section>
      <section className="workbench-pane workbench-pane--right">{right}</section>
    </div>
  );
}
