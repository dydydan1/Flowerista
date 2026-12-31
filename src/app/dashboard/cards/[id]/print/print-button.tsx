"use client";

import { primaryButton } from "@/components/ui";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={primaryButton}>
      Print sticker
    </button>
  );
}
