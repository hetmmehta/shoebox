"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While product photos are still being looked up, re-fetch the page every few seconds. */
export function PendingRefresher({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > 5 * 60_000) clearInterval(timer);
      else router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}
