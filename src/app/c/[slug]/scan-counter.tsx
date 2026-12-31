"use client";

import { useEffect } from "react";
import { countScan } from "./actions";

/** Counts from the browser, so link previews and bots that only fetch the page are left out. */
export function ScanCounter({ slug }: { slug: string }) {
  useEffect(() => {
    // A reload in the same tab is not a new scan.
    const key = `scanned:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage can be blocked. Then every load counts.
    }
    countScan(slug).catch(() => {});
  }, [slug]);
  return null;
}
