"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import {
  contentSchema,
  orderSchema,
  readContent,
  readOrder,
  saveErrorMessage,
  type ContentValues,
  type FieldErrors,
  type OrderValues,
} from "@/lib/card-content";
import { createClient } from "@/lib/supabase/server";

export type DraftState = {
  values: ContentValues & OrderValues;
  updatedAt?: string;
  errors?: FieldErrors;
  message?: string;
  saved?: boolean;
};

/** Creates the card when cardId is null, otherwise saves its draft. */
export async function saveDraft(
  cardId: string | null,
  previous: DraftState,
  formData: FormData,
): Promise<DraftState> {
  await requireStaff();
  const values = { ...readContent(formData), ...readOrder(formData) };
  const state = { values, updatedAt: previous.updatedAt };

  const content = contentSchema.safeParse(values);
  const order = orderSchema.safeParse(values);
  if (!content.success || !order.success) {
    return {
      ...state,
      errors: {
        ...(content.error && z.flattenError(content.error).fieldErrors),
        ...(order.error && z.flattenError(order.error).fieldErrors),
      },
    };
  }

  const supabase = await createClient();
  const args = {
    p_order_reference: order.data.order_reference,
    p_customer_contact: order.data.customer_contact,
    p_content: content.data,
  };
  const { data, error } = cardId
    ? await supabase.rpc("save_card_draft", {
        ...args,
        p_card_id: cardId,
        p_expected: previous.updatedAt,
      })
    : await supabase.rpc("create_card", args);
  if (error) {
    const message = saveErrorMessage(error);
    return error.code === "23505"
      ? { ...state, errors: { order_reference: [message] } }
      : { ...state, message };
  }

  revalidatePath("/dashboard", "layout");
  if (!cardId) redirect(`/dashboard/cards/${data}`);
  return {
    values: { ...content.data, ...order.data },
    updatedAt: data,
    message: "Draft saved.",
    saved: true,
  };
}

export type LinkState = { token?: string; error?: string };

export async function createFormLink(cardId: string): Promise<LinkState> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("new_form_link", { p_card_id: cardId });
  if (error) return { error: "Could not make a link. Reload the page and try again." };
  revalidatePath(`/dashboard/cards/${cardId}`);
  return { token: data };
}
