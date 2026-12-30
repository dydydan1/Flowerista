import { z } from "zod";
import { OCCASION_LABELS, type Occasion } from "@/lib/cards";

export type ContentValues = {
  recipient_name: string;
  sender_name: string;
  message: string;
  occasion: string;
  occasion_date: string;
  consent: boolean;
};
export type OrderValues = { order_reference: string; customer_contact: string };
export type FieldErrors = Partial<Record<keyof ContentValues | keyof OrderValues, string[]>>;

export const EMPTY_CONTENT: ContentValues = {
  recipient_name: "",
  sender_name: "",
  message: "",
  occasion: "",
  occasion_date: "",
  consent: false,
};

export const MESSAGE_LIMIT = 500;

/** Counts an emoji as Postgres char_length does, not as two UTF-16 units. */
export const countCharacters = (text: string) => [...text].length;

// Browsers send CRLF line breaks. Other control characters have no place in plain text.
const cleanLines = (text: string) =>
  text.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(/(?!\n)\p{Cc}/gu, "").trim();
const cleanLine = (text: string) => cleanLines(text).replace(/\n/g, " ");

const line = (max: number) =>
  z.string().transform(cleanLine).pipe(z.string().max(max, `Use ${max} characters or fewer.`));

/** A draft may be incomplete. Required fields are checked when the card is submitted. */
export const contentSchema = z
  .object({
    recipient_name: line(80),
    sender_name: line(80),
    message: z
      .string()
      .transform(cleanLines)
      .refine(
        (text) => countCharacters(text) <= MESSAGE_LIMIT,
        `Use ${MESSAGE_LIMIT} characters or fewer.`,
      ),
    occasion: z
      .string()
      .refine((value) => value === "" || Object.hasOwn(OCCASION_LABELS, value), "Choose an occasion."),
    occasion_date: z.union([z.literal(""), z.iso.date()], "Enter a valid date."),
    consent: z.boolean(),
  })
  .refine((c) => c.consent || !(c.recipient_name || c.sender_name || c.message), {
    path: ["consent"],
    message: "Tick this box before saving names or a message.",
  });

export const orderSchema = z.object({
  order_reference: line(64).pipe(z.string().min(1, "Enter the order reference.")),
  customer_contact: line(200),
});

export function readContent(formData: FormData): ContentValues {
  const text = (name: string) => String(formData.get(name) ?? "").slice(0, 5000);
  return {
    recipient_name: text("recipient_name"),
    sender_name: text("sender_name"),
    message: text("message"),
    occasion: text("occasion"),
    occasion_date: text("occasion_date"),
    consent: formData.get("consent") === "on",
  };
}

export function readOrder(formData: FormData): OrderValues {
  const text = (name: string) => String(formData.get(name) ?? "").slice(0, 5000);
  return { order_reference: text("order_reference"), customer_contact: text("customer_contact") };
}

/** Database rows use null for empty fields; form inputs use "". */
export function toContentValues(row: {
  recipient_name: string | null;
  sender_name: string | null;
  message: string | null;
  occasion: Occasion | null;
  occasion_date: string | null;
  consent: boolean;
}): ContentValues {
  return {
    recipient_name: row.recipient_name ?? "",
    sender_name: row.sender_name ?? "",
    message: row.message ?? "",
    occasion: row.occasion ?? "",
    occasion_date: row.occasion_date ?? "",
    consent: row.consent,
  };
}

/** Turns a refused save into words for the person at the form. */
export function saveErrorMessage(error: { code?: string; message: string }) {
  if (error.code === "23505") return "This order reference already has a card.";
  if (error.message === "stale_draft")
    return "Someone else changed this card after you opened it. Copy your changes, then reload the page.";
  if (error.message === "not_editable") return "This card can no longer be edited here.";
  return "Could not save. Please try again.";
}
