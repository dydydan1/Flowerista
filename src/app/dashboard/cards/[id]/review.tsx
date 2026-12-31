"use client";

import { useState, useTransition } from "react";
import { CardEditor } from "@/components/card-editor";
import { CardView } from "@/components/card-view";
import { field, primaryButton, secondaryButton } from "@/components/ui";
import type { ContentValues, SaveResult, Suggestion } from "@/lib/card-content";
import { STATUS_LABELS, type CardStatus } from "@/lib/cards";
import { approveVersion, moveCard, rejectVersion, reviseVersion } from "../actions";

export type ReviewVersion = { id: string; content: ContentValues };

const STEPS: CardStatus[] = ["approved", "ready_to_print", "printed", "completed"];

function useAction() {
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

/** Shows the version waiting for review next to the live one, or only the live one. */
export function Review({
  waiting,
  live,
  suggestions,
}: {
  waiting?: ReviewVersion;
  live?: ReviewVersion;
  suggestions: Suggestion[];
}) {
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const { run, pending, error } = useAction();
  const version = waiting ?? live;
  if (!version) return null;

  if (editing) {
    return (
      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {waiting ? "Correct this card" : "Edit this card"}
          </h2>
          <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
            Cancel
          </button>
        </div>
        <CardEditor
          initial={{ ...version.content, order_reference: "", customer_contact: "" }}
          suggestions={suggestions}
          saveLabel={waiting ? "Save correction" : "Send edit to review"}
          save={(values) => reviseVersion(version.id, values)}
        />
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="grid max-w-4xl items-start gap-8 md:grid-cols-2">
        {waiting && (
          <div>
            <h2 className="mb-2 font-semibold">Waiting for review</h2>
            <CardView {...waiting.content} />
          </div>
        )}
        {live && (
          <div>
            <h2 className="mb-2 font-semibold">Approved version</h2>
            <CardView {...live.content} />
          </div>
        )}
      </div>
      {waiting && live && (
        <p className="text-stone-600">
          The approved version stays in use until you approve the new one.
        </p>
      )}
      {rejecting && waiting ? (
        <form
          className="max-w-md space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => rejectVersion(waiting.id, note));
          }}
        >
          <label className="block text-sm font-medium">
            What should change? (optional)
            <textarea
              autoFocus
              rows={3}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={field}
            />
          </label>
          <p className="text-sm text-stone-600">
            {live
              ? "The approved version stays in use. Only staff see this note."
              : "The card goes back to Draft. The customer sees this note when they open their form link again."}
          </p>
          <div className="flex flex-wrap gap-3">
            <button disabled={pending} className={primaryButton}>
              {pending ? "Rejecting…" : "Reject card"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setRejecting(false)}
              className={secondaryButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          {waiting && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => approveVersion(waiting.id))}
              className={primaryButton}
            >
              {pending ? "Approving…" : "Approve"}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => setEditing(true)}
            className={secondaryButton}
          >
            {waiting ? "Correct" : "Edit card"}
          </button>
          {waiting && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setRejecting(true)}
              className={secondaryButton}
            >
              Reject
            </button>
          )}
        </div>
      )}
      {error}
    </section>
  );
}

/** Moves an approved card one step forward, or back after a wrong click. */
export function StatusSteps({ cardId, status }: { cardId: string; status: CardStatus }) {
  const { run, pending, error } = useAction();
  const step = STEPS.indexOf(status);
  const next = STEPS[step + 1];
  const back = STEPS[step - 1];

  return (
    <section className="mb-8 max-w-xl rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="font-semibold">Order progress</h2>
      <ol className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-600">
        {STEPS.map((name) => (
          <li
            key={name}
            aria-current={name === status ? "step" : undefined}
            className="aria-[current=step]:font-semibold aria-[current=step]:text-rose-700"
          >
            {STATUS_LABELS[name]}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-3">
        {next && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => moveCard(cardId, status, next))}
            className={primaryButton}
          >
            Mark as {STATUS_LABELS[next]}
          </button>
        )}
        {back && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => moveCard(cardId, status, back))}
            className={secondaryButton}
          >
            Back to {STATUS_LABELS[back]}
          </button>
        )}
      </div>
      <div className="mt-2">{error}</div>
    </section>
  );
}
