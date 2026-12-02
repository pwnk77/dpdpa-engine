"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// After a save, the server sends you back with ?at=<element id>. This brings that element into view,
// so recording a result never loses your place on a long page.
export function ScrollTo() {
  const path = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    const id = params.get("at") || (typeof window !== "undefined" ? decodeURIComponent(window.location.hash.slice(1)) : "");
    if (!id) return;
    // Wait for the router's own scroll-to-top after navigation, then bring the item into view.
    const timers = [60, 250].map((ms) => window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: "center" });
    }, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [path, params]);
  return null;
}
