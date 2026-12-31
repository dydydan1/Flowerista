"use client";

import { useState, useTransition } from "react";
import type { SaveResult } from "@/lib/card-content";

/** Runs a server action from a button and shows why it failed. */
export function useAction() {
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<SaveResult>) =>
    startTransition(async () => {
      try {
        setMessage((await action()).message);
      } catch {
        setMessage("Could not reach the server. Check your connection, then try again.");
      }
    });
  const error = (
    <p role="alert" className="text-sm text-red-700 empty:hidden">
      {!pending && message}
    </p>
  );
  return { run, pending, error };
}
