"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import type { CardStatus } from "@/lib/cards";
import type { CardValues, SaveResult } from "@/lib/card-content";
import {
  completeSchema,
  contentSchema,
  fieldErrors,
  noteSchema,
  orderSchema,
  saveError,
} from "@/lib/card-schema";
import { createClient } from "@/lib/supabase/server";

function parse(values: CardValues, schema: typeof contentSchema) {
  const content = schema.safeParse(values);
  const order = orderSchema.safeParse(values);
  if (!content.success || !order.success) {
    return { invalid: fieldErrors(content.error, order.error) };
  }
  return {
    args: {
      p_order_reference: order.data.order_reference,
      p_customer_contact: order.data.customer_contact,
      p_content: content.data,
    },
  };
}

export async function createCard(values: CardValues): Promise<SaveResult> {
  await requireStaff();
  const { args, invalid } = parse(values, contentSchema);
  if (!args) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_card", args);
  if (error) return saveError(error);
  revalidatePath("/dashboard");
  redirect(`/dashboard/cards/${data}`);
}

/** complete refuses an unfinished card, for the step before confirming. */
export async function saveDraft(
  cardId: string,
  complete: boolean,
  values: CardValues,
  updatedAt: string | undefined,
): Promise<SaveResult> {
  await requireStaff();
  const { args, invalid } = parse(values, complete ? completeSchema : contentSchema);
  if (!args) return invalid;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_card_draft", {
    ...args,
    p_card_id: cardId,
    p_expected: updatedAt,
  });
  if (error) return saveError(error);
  revalidatePath("/dashboard", "layout");
  return { updatedAt: data, message: "Draft saved." };
}

export async function submitCard(
  cardId: string,
  values: CardValues,
  updatedAt: string | undefined,
): Promise<SaveResult> {
  await requireStaff();
  const { args, invalid } = parse(values, completeSchema);
  if (!args) return invalid;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_card", {
    ...args,
    p_card_id: cardId,
    p_expected: updatedAt,
  });
  if (error) return saveError(error);
  revalidatePath("/dashboard", "layout");
  return { updatedAt };
}

async function review(
  name: "approve_version" | "reject_version" | "revise_version" | "move_card" | "set_card_active",
  args: object,
): Promise<SaveResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return saveError(error);
  revalidatePath("/dashboard", "layout");
  return {};
}

export async function approveVersion(versionId: string): Promise<SaveResult> {
  await requireStaff();
  return review("approve_version", { p_version_id: versionId });
}

export async function rejectVersion(versionId: string, note: string): Promise<SaveResult> {
  await requireStaff();
  const parsed = noteSchema.safeParse(note);
  if (!parsed.success) return { message: parsed.error.issues[0].message };
  return review("reject_version", { p_version_id: versionId, p_note: parsed.data });
}

/** Corrects a version waiting for review, or starts an edit of an approved one. */
export async function reviseVersion(versionId: string, values: CardValues): Promise<SaveResult> {
  await requireStaff();
  // Consent was given with the version being revised.
  const content = completeSchema.safeParse({ ...values, consent: true });
  if (!content.success) return fieldErrors(content.error);
  return review("revise_version", { p_version_id: versionId, p_content: content.data });
}

export async function moveCard(
  cardId: string,
  from: CardStatus,
  to: CardStatus,
): Promise<SaveResult> {
  await requireStaff();
  return review("move_card", { p_card_id: cardId, p_from: from, p_to: to });
}

export async function setCardActive(cardId: string, active: boolean): Promise<SaveResult> {
  await requireStaff();
  return review("set_card_active", { p_card_id: cardId, p_active: active });
}

export type LinkState = { token?: string; error?: string };

async function createLink(name: "new_form_link" | "new_edit_link", cardId: string): Promise<LinkState> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, { p_card_id: cardId });
  if (error) return { error: "Could not make a link. Reload the page and try again." };
  revalidatePath(`/dashboard/cards/${cardId}`);
  return { token: data };
}

export async function createFormLink(cardId: string) {
  return createLink("new_form_link", cardId);
}

/** Also how staff recover a lost link: only its hash is stored, so a new one replaces it. */
export async function createEditLink(cardId: string) {
  return createLink("new_edit_link", cardId);
}
