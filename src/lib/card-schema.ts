import { z } from "zod";
import { countCharacters, MESSAGE_LIMIT, type SaveResult } from "@/lib/card-content";
import { FONTS, TEMPLATES } from "@/lib/card-design";
import { OCCASION_LABELS } from "@/lib/cards";

// Browsers send CRLF line breaks. Other control characters have no place in plain text.
const cleanLines = (text: string) =>
  text.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(/(?!\n)\p{Cc}/gu, "").trim();
const cleanLine = (text: string) => cleanLines(text).replace(/\n/g, " ");

const line = (max: number) =>
  z.string().transform(cleanLine).pipe(z.string().max(max, `Use ${max} characters or fewer.`));

const paragraphs = z
  .string()
  .transform(cleanLines)
  .refine(
    (text) => countCharacters(text) <= MESSAGE_LIMIT,
    `Use ${MESSAGE_LIMIT} characters or fewer.`,
  );

/** What staff write when they reject a card. */
export const noteSchema = paragraphs;

const oneOf = (options: object, message: string) =>
  z.string().refine((value) => Object.hasOwn(options, value), message);

/** A draft may be incomplete. */
export const contentSchema = z
  .object({
    recipient_name: line(80),
    sender_name: line(80),
    message: paragraphs,
    occasion: z.literal("").or(oneOf(OCCASION_LABELS, "Choose an occasion.")),
    occasion_date: z.union([z.literal(""), z.iso.date()], "Enter a valid date."),
    template_id: oneOf(TEMPLATES, "Choose a design."),
    font_id: oneOf(FONTS, "Choose a font."),
    consent: z.boolean(),
  })
  .refine((c) => c.consent || !(c.recipient_name || c.sender_name || c.message), {
    path: ["consent"],
    message: "Tick this box before saving names or a message.",
  });

/** A card going to review must be complete. */
export const completeSchema = contentSchema.superRefine((c, context) => {
  const require = (path: keyof typeof c, message: string) =>
    c[path] || context.addIssue({ code: "custom", path: [path], message });
  require("recipient_name", "Enter the recipient’s name.");
  require("message", "Write a message.");
  require("occasion", "Choose an occasion.");
});

export const orderSchema = z.object({
  order_reference: line(64).pipe(z.string().min(1, "Enter the order reference.")),
  customer_contact: line(200),
});

export const fieldErrors = (...errors: (z.ZodError | undefined)[]): SaveResult => ({
  errors: Object.assign({}, ...errors.map((error) => error && z.flattenError(error).fieldErrors)),
});

/** Turns a refused save into words for the person at the form. */
export function saveError(error: { code?: string; message: string }): SaveResult {
  if (error.code === "23505")
    return { errors: { order_reference: ["This order reference already has a card."] } };
  if (error.message === "stale_draft")
    return {
      message:
        "Someone else changed this card after you opened it. Copy your changes, then reload the page.",
    };
  if (error.message === "card_changed")
    return { message: "This card changed after you opened it. Reload the page to see it now." };
  if (error.message === "not_editable")
    return { message: "This card can no longer be edited here." };
  return { message: "Could not save. Please try again." };
}
