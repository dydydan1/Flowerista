"use client";

import { useActionState, useState } from "react";
import { field, secondaryButton } from "@/components/ui";
import { createFormLink, type LinkState } from "../actions";

export function FormLink({ cardId, hasLink }: { cardId: string; hasLink: boolean }) {
  const [state, action, pending] = useActionState<LinkState>(
    () => createFormLink(cardId),
    {},
  );
  const [copied, setCopied] = useState<string>();
  // The token sits after # so browsers never send it in a page request.
  const link = state.token && `${window.location.origin}/form#${state.token}`;

  return (
    <section className="mt-6 max-w-xl rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">Customer form link</h2>
      {link ? (
        <>
          <label className="mt-2 block text-sm">
            Copy this now and send it to the customer. It will not be shown again.
            <input
              readOnly
              value={link}
              onFocus={(event) => event.target.select()}
              className={field}
            />
          </label>
          <button
            type="button"
            className={`mt-3 ${secondaryButton}`}
            onClick={() =>
              navigator.clipboard.writeText(link).then(
                () => setCopied(link),
                () => setCopied(undefined),
              )
            }
          >
            {copied === link ? "Copied" : "Copy link"}
          </button>
        </>
      ) : (
        <p className="mt-1 text-sm text-stone-600">
          {hasLink
            ? "A link was already made. Making a new one stops the old link from working."
            : "The customer can fill in the card on their own phone."}
        </p>
      )}
      <form action={action} className="mt-3">
        <button disabled={pending} className={secondaryButton}>
          {pending ? "Making link…" : hasLink || link ? "Make a new link" : "Make form link"}
        </button>
      </form>
      <p role="alert" className="mt-2 text-sm text-red-700 empty:hidden">
        {state.error}
      </p>
    </section>
  );
}
