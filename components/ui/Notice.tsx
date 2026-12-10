import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type NoticeTone = "info" | "danger";

const toneClasses: Record<NoticeTone, string> = {
  info: "border-border bg-surface-muted text-fg",
  danger: "border-danger/30 bg-danger-soft text-danger",
};

type NoticeProps = {
  tone?: NoticeTone;
  children: ReactNode;
  className?: string;
};

export function Notice({ tone = "info", children, className }: NoticeProps) {
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-control border px-4 py-3 text-sm", toneClasses[tone], className)}
    >
      {children}
    </p>
  );
}
