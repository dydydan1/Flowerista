"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CardView, TemplateSwatch } from "@/components/card-view";
import { field, primaryButton, secondaryButton } from "@/components/ui";
import {
  countCharacters,
  MESSAGE_LIMIT,
  type CardValues,
  type FieldErrors,
  type SaveResult,
  type Suggestion,
} from "@/lib/card-content";
import { FONTS, TEMPLATES, type FontId, type TemplateId } from "@/lib/card-design";
import { FONT_CLASSES } from "@/lib/card-fonts";
import { OCCASION_LABELS } from "@/lib/cards";

const EMOJI = [
  ..."🌷🌹🌸🌺🌻🌼💐🪷🍀🌿💕💖💗💘💞💛💜🤍🥰😍😘😊🥹🤗🙏🎂🎉🎈🎁🥂✨🌟",
  "❤️",
  "🎓",
  "👏",
  "💪",
];

const labelClass = "block text-sm font-medium";

// Defined once, so React calls it only when the heading appears and not on every render.
const focusOnArrival = (element: HTMLElement | null) => element?.focus();

type Save = (values: CardValues, updatedAt: string | undefined) => Promise<SaveResult>;

export function CardEditor({
  initial,
  initialUpdatedAt,
  suggestions,
  staff = false,
  saveLabel,
  consentLabel,
  save,
  check,
  submit,
}: {
  initial: CardValues;
  initialUpdatedAt?: string;
  suggestions: Suggestion[];
  /** Shows the order fields. */
  staff?: boolean;
  saveLabel?: string;
  /** Leave out when consent was already given, to hide the privacy notice. */
  consentLabel?: string;
  /** Leave out to allow only a complete, confirmed card. */
  save?: Save;
  /** Runs before the final preview and refuses an unfinished card. Leave out to hide that step. */
  check?: Save;
  submit?: Save;
}) {
  const [values, setValues] = useState(initial);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [result, setResult] = useState<SaveResult>({});
  const [confirming, setConfirming] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);

  const errors: FieldErrors = result.errors ?? {};
  const count = countCharacters(values.message);
  const ideas = suggestions.filter(({ occasion }) => occasion === values.occasion);

  // Runs once the messages are on the page, so the first problem can take focus.
  useEffect(() => {
    if (result.errors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [result]);

  const set = <K extends keyof CardValues>(name: K, value: CardValues[K]) => {
    setValues((current) => ({ ...current, [name]: value }));
    setResult({});
  };

  function run(action: Save, onSuccess?: () => void) {
    startTransition(async () => {
      let next: SaveResult;
      try {
        next = await action(values, updatedAt);
      } catch {
        next = { message: "Could not reach the server. Check your connection, then try again." };
      }
      setResult(next);
      if (next.updatedAt) {
        setUpdatedAt(next.updatedAt);
        onSuccess?.();
      } else if (next.errors) {
        setConfirming(false);
      }
    });
  }

  function insertEmoji(emoji: string) {
    const box = message.current;
    const start = box?.selectionStart ?? values.message.length;
    const end = box?.selectionEnd ?? start;
    set("message", values.message.slice(0, start) + emoji + values.message.slice(end));
    setTimeout(() => {
      box?.focus();
      box?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  function chooseIdea(body: string) {
    const own = values.message.trim() && !suggestions.some((idea) => idea.body === values.message);
    if (!own || window.confirm("Replace the message you wrote?")) set("message", body);
  }

  const invalid = (name: keyof CardValues, describedBy = "") => {
    const ids = [describedBy, errors[name] && `${name}-error`].filter(Boolean).join(" ");
    return { "aria-invalid": errors[name] ? true : undefined, "aria-describedby": ids || undefined };
  };
  const error = (name: keyof CardValues) =>
    errors[name] && (
      <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
        {errors[name][0]}
      </p>
    );
  const textInput = (
    name: "order_reference" | "customer_contact" | "recipient_name" | "sender_name",
    label: string,
    maxLength: number,
  ) => (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input
        id={name}
        autoComplete="off"
        maxLength={maxLength}
        value={values[name]}
        onChange={(event) => set(name, event.target.value)}
        className={field}
        {...invalid(name)}
      />
      {error(name)}
    </div>
  );

  const status = (
    <p role="status" className={`text-sm ${result.updatedAt ? "text-emerald-800" : "text-red-700"}`}>
      {!pending && (result.errors ? "Please fix the fields marked above." : result.message)}
    </p>
  );

  if (confirming && submit) {
    return (
      <section className="mx-auto max-w-md">
        <h2 tabIndex={-1} ref={focusOnArrival} className="text-xl font-semibold outline-none">
          Check your card
        </h2>
        <p className="mt-1 mb-5 text-stone-600">
          This is how it will look. After you confirm, the shop reviews it before it is printed.
        </p>
        <CardView {...values} />
        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={pending}
            onClick={() => run(submit)}
            className={`w-full ${primaryButton}`}
          >
            {pending ? "Sending…" : "Confirm and send for review"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setConfirming(false);
              setResult({});
            }}
            className={`w-full ${secondaryButton}`}
          >
            Back to editing
          </button>
          {status}
        </div>
      </section>
    );
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (save) run(save);
      }}
      className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_24rem]"
    >
      <div className="space-y-5">
        {staff && (
          <>
            {textInput("order_reference", "Order reference", 64)}
            {textInput("customer_contact", "Customer contact (optional, staff only)", 200)}
            <h2 className="border-t border-stone-200 pt-5 text-lg font-semibold">Card message</h2>
          </>
        )}
        {textInput("recipient_name", "Recipient name", 80)}
        {textInput("sender_name", "Sender name (optional)", 80)}
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="occasion" className={labelClass}>
              Occasion
            </label>
            <select
              id="occasion"
              value={values.occasion}
              onChange={(event) => set("occasion", event.target.value)}
              className={field}
              {...invalid("occasion")}
            >
              <option value="">Choose one</option>
              {Object.entries(OCCASION_LABELS).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
            {error("occasion")}
          </div>
          <div>
            <label htmlFor="occasion_date" className={labelClass}>
              Occasion date (optional)
            </label>
            <input
              id="occasion_date"
              type="date"
              value={values.occasion_date}
              onChange={(event) => set("occasion_date", event.target.value)}
              className={field}
              {...invalid("occasion_date")}
            />
            {error("occasion_date")}
          </div>
        </div>

        <div>
          <label htmlFor="message" className={labelClass}>
            Message
          </label>
          <textarea
            id="message"
            ref={message}
            rows={6}
            value={values.message}
            onChange={(event) => set("message", event.target.value)}
            className={field}
            {...invalid("message", "message-count")}
          />
          <div className="mt-1 flex items-center justify-between gap-3">
            <button
              type="button"
              aria-expanded={emojiOpen}
              onClick={() => setEmojiOpen(!emojiOpen)}
              className="py-1.5 text-sm font-medium text-rose-700 underline underline-offset-4"
            >
              {emojiOpen ? "Hide emoji" : "Add emoji"}
            </button>
            <p
              id="message-count"
              className={`text-sm tabular-nums ${count > MESSAGE_LIMIT ? "font-medium text-red-700" : "text-stone-600"}`}
            >
              {count} of {MESSAGE_LIMIT} characters
            </p>
          </div>
          {error("message")}
          {emojiOpen && (
            <div
              role="group"
              aria-label="Emoji"
              className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] rounded-md border border-stone-200 bg-white p-2"
            >
              {EMOJI.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => insertEmoji(emoji)}
                  className="h-11 rounded text-2xl hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-rose-700"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {ideas.length > 0 && (
          <div role="group" aria-labelledby="ideas-title">
            <p id="ideas-title" className="text-sm font-medium">
              Need an idea? Choose one, then make it yours.
            </p>
            <div className="mt-2 space-y-2">
              {ideas.map(({ body }) => (
                <button
                  key={body}
                  type="button"
                  onClick={() => chooseIdea(body)}
                  className="block w-full rounded-md border border-stone-200 bg-white px-3 py-2.5 text-left text-sm hover:border-stone-400 focus-visible:outline-2 focus-visible:outline-rose-700"
                >
                  {body}
                </button>
              ))}
            </div>
          </div>
        )}

        <fieldset>
          <legend className="text-sm font-medium">Design</legend>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.entries(TEMPLATES) as [TemplateId, string][]).map(([id, name]) => (
              <label
                key={id}
                className="cursor-pointer rounded-md border-2 border-stone-200 bg-white p-1.5 text-center text-sm has-checked:border-rose-700 has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rose-700"
              >
                <input
                  type="radio"
                  name="template_id"
                  value={id}
                  checked={values.template_id === id}
                  onChange={() => set("template_id", id)}
                  className="sr-only"
                />
                <TemplateSwatch id={id} />
                <span className="mt-1.5 block">{name}</span>
              </label>
            ))}
          </div>
          {error("template_id")}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium">Font</legend>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.entries(FONTS) as [FontId, string][]).map(([id, name]) => (
              <label
                key={id}
                className={`flex min-h-12 cursor-pointer items-center justify-center rounded-md border-2 border-stone-200 bg-white px-2 has-checked:border-rose-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rose-700 ${FONT_CLASSES[id]}`}
              >
                <input
                  type="radio"
                  name="font_id"
                  value={id}
                  checked={values.font_id === id}
                  onChange={() => set("font_id", id)}
                  className="sr-only"
                />
                {name}
              </label>
            ))}
          </div>
          {error("font_id")}
        </fieldset>
      </div>

      <section
        aria-label="Preview"
        className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        <h2 className="mb-2 text-sm font-medium">Preview</h2>
        <CardView {...values} />
      </section>

      <div className="space-y-5">
        {consentLabel && (
          <div className="rounded-md border border-stone-200 bg-white p-4 text-sm">
            <p className="font-medium">Privacy notice</p>
            <p className="mt-1 text-stone-600">
              We save these names and this message only to make the flower card. Shop staff can read
              them, and so can anyone who scans the card’s QR code or has its link. Unfinished drafts
              are deleted after 30 days. An approved card stays online until the shop removes it, and
              you can ask the shop to remove it at any time.
            </p>
            <label className="mt-3 flex items-start gap-2">
              <input
                type="checkbox"
                checked={values.consent}
                onChange={(event) => set("consent", event.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-rose-700"
                {...invalid("consent")}
              />
              {consentLabel}
            </label>
            {error("consent")}
          </div>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          {check && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(check, () => setConfirming(true))}
              className={primaryButton}
            >
              Preview and confirm
            </button>
          )}
          {save && (
            <button disabled={pending} className={check ? secondaryButton : primaryButton}>
              {pending ? "Saving…" : saveLabel}
            </button>
          )}
        </div>
        {status}
      </div>
    </form>
  );
}
