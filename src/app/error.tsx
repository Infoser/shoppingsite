"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <AlertTriangle className="size-12 text-danger" />
      <h1 className="mt-5 font-display text-3xl font-extrabold text-ink">Something broke</h1>
      <p className="mt-2 text-ink-soft">
        We hit an unexpected error. Try again — if it keeps happening, the backend may need a
        look.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
