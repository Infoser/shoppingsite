import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-xl bg-ink/8", className)}
      {...props}
    />
  );
}

export function Alert({
  tone = "neutral",
  title,
  children,
  className,
}: {
  tone?: "neutral" | "info" | "success" | "warning" | "danger";
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: "border-ink/12 bg-ink/4 text-ink-soft",
    info: "border-primary/25 bg-primary-soft text-ink",
    success: "border-success/30 bg-success-soft text-ink",
    warning: "border-warning/45 bg-warning-soft text-ink",
    danger: "border-danger/25 bg-danger-soft text-ink",
  } as const;

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-xl border-2 px-4 py-3 text-sm", tones[tone], className)}
    >
      {title ? <p className="mb-1 font-bold text-ink">{title}</p> : null}
      {children}
    </div>
  );
}
