import type { ReactNode } from "react";

type EmptyStateProps = {
  icon: ReactNode;
  title: string;
  children: ReactNode;
};

/** Centered placeholder with an icon, a title and one helpful line. */
export function EmptyState({ icon, title, children }: EmptyStateProps) {
  return (
    <div className="m-auto flex max-w-xs flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-pill bg-surface-muted text-muted">{icon}</span>
      <p className="font-semibold text-fg">{title}</p>
      <p className="text-sm text-muted">{children}</p>
    </div>
  );
}
