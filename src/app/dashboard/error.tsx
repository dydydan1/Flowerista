"use client";

import { secondaryButton } from "@/components/ui";

export default function DashboardError() {
  return (
    <div role="alert">
      <h1 className="text-2xl font-semibold">This page could not load</h1>
      <p className="mt-2 text-stone-600">Check your connection, then try again.</p>
      <button onClick={() => location.reload()} className={`mt-6 ${secondaryButton}`}>
        Try again
      </button>
    </div>
  );
}
