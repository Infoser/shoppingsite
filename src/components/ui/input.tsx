import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-11 w-full rounded-xl border-2 border-ink/12 bg-paper-raised px-3.5 text-sm text-ink transition-colors",
        "placeholder:text-ink-faint hover:border-ink/20",
        "focus:border-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1",
        "disabled:cursor-not-allowed disabled:bg-ink/4 disabled:opacity-70",
        "aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}
