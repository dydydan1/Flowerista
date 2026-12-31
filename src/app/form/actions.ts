"use server";

import { z } from "zod";
import {
  toContentValues,
  type CardValues,
  type ContentValues,
  type SaveResult,
  type Suggestion,
} from "@/lib/card-content";
import { completeSchema, contentSchema, fieldErrors, saveError } from "@/lib/card-schema";
import { createClient } from "@/lib/supabase/server";

const tokenSchema = z.string().regex(/^[\w-]{43}$/);

export type OpenedForm =
  | {
      status: "open";
      orderReference: string;
      values: ContentValues;
      updatedAt: string;
      suggestions: Suggestion[];
      note: string | null;
    }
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
    values: toContentValues(data, false),
    updatedAt: data.updated_at,
    suggestions: data.suggestions ?? [],
    note: data.note,
  };
}

export async function saveForm(
  token: string,
  complete: boolean,
  values: CardValues,
  updatedAt: string | undefined,
): Promise<SaveResult> {
  if (!tokenSchema.safeParse(token).success) return { message: "This link is not working." };
  const content = (complete ? completeSchema : contentSchema).safeParse(values);
  if (!content.success) return fieldErrors(content.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_form", {
    p_token: token,
    p_content: content.data,
    p_expected: updatedAt,
  });
  if (error) return saveError(error);
  return { updatedAt: data, message: "Saved. You can come back to this link to finish it." };
}

export async function submitForm(
  token: string,
  values: CardValues,
  updatedAt: string | undefined,
): Promise<SaveResult> {
  if (!tokenSchema.safeParse(token).success) return { message: "This link is not working." };
  const content = completeSchema.safeParse(values);
  if (!content.success) return fieldErrors(content.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_form", {
    p_token: token,
    p_content: content.data,
    p_expected: updatedAt,
  });
  if (error) return saveError(error);
  return { updatedAt };
}
