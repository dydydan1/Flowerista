"use server";

import { z } from "zod";
import {
  contentSchema,
  readContent,
  saveErrorMessage,
  toContentValues,
  type ContentValues,
  type FieldErrors,
} from "@/lib/card-content";
import { createClient } from "@/lib/supabase/server";

const tokenSchema = z.string().regex(/^[\w-]{43}$/);

export type OpenedForm =
  | { status: "open"; orderReference: string; values: ContentValues; updatedAt: string }
  | { status: "closed" }
  | { status: "failed" };

export async function openForm(token: string): Promise<OpenedForm> {
  if (!tokenSchema.safeParse(token).success) return { status: "closed" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_form", { p_token: token });
  if (error) return { status: "failed" };
  if (!data) return { status: "closed" };
  return {
    status: "open",
    orderReference: data.order_reference,
    // Agreement is given by the person at the form, so it never arrives already ticked.
    values: { ...toContentValues(data), consent: false },
    updatedAt: data.updated_at,
  };
}

export type FormState = {
  values: ContentValues;
  updatedAt: string;
  errors?: FieldErrors;
  message?: string;
  saved?: boolean;
};

export async function saveForm(
  token: string,
  previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readContent(formData);
  const state = { values, updatedAt: previous.updatedAt };
  if (!tokenSchema.safeParse(token).success) {
    return { ...state, message: "This link is not working." };
  }

  const content = contentSchema.safeParse(values);
  if (!content.success) {
    return { ...state, errors: z.flattenError(content.error).fieldErrors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_form", {
    p_token: token,
    p_content: content.data,
    p_expected: previous.updatedAt,
  });
  if (error) return { ...state, message: saveErrorMessage(error) };
  return {
    values: content.data,
    updatedAt: data,
    message: "Saved. You can come back to this link to change it.",
    saved: true,
  };
}
