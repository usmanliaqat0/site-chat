import { cn } from "@/lib/cn";

type AvatarSize = "xs" | "sm" | "md" | "lg";
type AvatarTone = "brand" | "solid" | "owner" | "success";

const sizeClasses: Record<AvatarSize, string> = {
  xs: "size-6 text-xs",
  sm: "size-7 text-xs",
  md: "size-10 text-sm",
  lg: "size-14 text-xl",
};

const toneClasses: Record<AvatarTone, string> = {
  brand: "bg-brand-soft text-brand-soft-fg",
  solid: "bg-brand text-brand-fg",
  owner: "bg-owner-soft text-owner-fg",
  success: "bg-success-soft text-success",
};

type AvatarProps = {
  /** The first letter of this name is shown. */
  name: string;
  size?: AvatarSize;
  tone?: AvatarTone;
  className?: string;
};

/** Round initial used for assistants, visitors, leads and owned agents. */
export function Avatar({ name, size = "sm", tone = "brand", className }: AvatarProps) {
  const initial = [...name.trim()][0]?.toUpperCase() ?? "?";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-pill font-semibold select-none",
        sizeClasses[size],
        toneClasses[tone],
        className,
      )}
    >
      {initial}
    </span>
  );
}
