import type { Occasion } from "@/lib/cards";
import { DEFAULT_FONT, DEFAULT_TEMPLATE } from "@/lib/card-design";

export type ContentValues = {
  recipient_name: string;
  sender_name: string;
  message: string;
  occasion: string;
  occasion_date: string;
  template_id: string;
  font_id: string;
  consent: boolean;
};
export type OrderValues = { order_reference: string; customer_contact: string };
export type CardValues = ContentValues & OrderValues;
export type FieldErrors = Partial<Record<keyof CardValues, string[]>>;
export type Suggestion = { occasion: Occasion; body: string };

/** What a save or submit answers. updatedAt is present only when it worked. */
export type SaveResult = { updatedAt?: string; errors?: FieldErrors; message?: string };

export const EMPTY_CONTENT: ContentValues = {
  recipient_name: "",
  sender_name: "",
  message: "",
  occasion: "",
  occasion_date: "",
  template_id: DEFAULT_TEMPLATE,
  font_id: DEFAULT_FONT,
  consent: false,
};

export const MESSAGE_LIMIT = 500;

/** Counts an emoji as Postgres char_length does, not as two UTF-16 units. */
export const countCharacters = (text: string) => [...text].length;

/** Database rows use null for empty fields; form inputs use "". */
export function toContentValues(
  row: { [K in Exclude<keyof ContentValues, "consent">]: string | null },
  consent: boolean,
): ContentValues {
  return {
    recipient_name: row.recipient_name ?? "",
    sender_name: row.sender_name ?? "",
    message: row.message ?? "",
    occasion: row.occasion ?? "",
    occasion_date: row.occasion_date ?? "",
    template_id: row.template_id ?? DEFAULT_TEMPLATE,
    font_id: row.font_id ?? DEFAULT_FONT,
    consent,
  };
}
