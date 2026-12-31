"use client";

import { useActionState, useState } from "react";
import { field, secondaryButton } from "@/components/ui";
import { createEditLink, createFormLink, type LinkState } from "../actions";

const KINDS = {
  form: {
    title: "Customer form link",
    path: "/form",
    create: createFormLink,
    none: "The customer can fill in the card on their own phone.",
  },
  edit: {
    title: "Customer edit link",
    path: "/edit",
    create: createEditLink,
    none: "The customer can change this card on their own phone. You review every change.",
  },
};

export function PrivateLink({
  kind,
  cardId,
  hasLink,
}: {
  kind: keyof typeof KINDS;
  cardId: string;
  hasLink: boolean;
}) {
  const { title, path, create, none } = KINDS[kind];
  const [state, action, pending] = useActionState<LinkState>(
    () => create(cardId),
    {},
  );
  const [copied, setCopied] = useState<string>();
  // The token sits after # so browsers never send it in a page request.
  const link = state.token && `${window.location.origin}${path}#${state.token}`;

  return (
    <section className="mb-8 max-w-xl rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">{title}</h2>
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
            ? "A link was already made and cannot be shown again. If it was lost, make a new one. The old link will stop working."
            : none}
        </p>
      )}
      <form action={action} className="mt-3">
        <button disabled={pending} className={secondaryButton}>
          {pending ? "Making link…" : hasLink || link ? "Make a new link" : "Make link"}
        </button>
      </form>
      <p role="alert" className="mt-2 text-sm text-red-700 empty:hidden">
        {state.error}
      </p>
    </section>
  );
}
