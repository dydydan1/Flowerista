"use client";

import { useActionState } from "react";
import { CardFields, errorProps, FieldError } from "@/components/card-fields";
import { field, primaryButton } from "@/components/ui";
import type { ContentValues, OrderValues } from "@/lib/card-content";
import { saveDraft } from "./actions";

export function DraftForm({
  cardId,
  values,
  updatedAt,
}: {
  cardId: string | null;
  values: ContentValues & OrderValues;
  updatedAt?: string;
}) {
  const [state, action, pending] = useActionState(saveDraft.bind(null, cardId), {
    values,
    updatedAt,
  });
  const errors = state.errors ?? {};

  return (
    <form action={action} className="mt-6 max-w-xl space-y-5">
      <div>
        <label htmlFor="order_reference" className="block text-sm font-medium">
          Order reference
        </label>
        <input
          id="order_reference"
          name="order_reference"
          required
          autoComplete="off"
          maxLength={64}
          defaultValue={state.values.order_reference}
          className={field}
          {...errorProps("order_reference", errors.order_reference)}
        />
        <FieldError id="order_reference" errors={errors.order_reference} />
      </div>
      <div>
        <label htmlFor="customer_contact" className="block text-sm font-medium">
          Customer contact (optional, staff only)
        </label>
        <input
          id="customer_contact"
          name="customer_contact"
          autoComplete="off"
          maxLength={200}
          defaultValue={state.values.customer_contact}
          className={field}
          {...errorProps("customer_contact", errors.customer_contact)}
        />
        <FieldError id="customer_contact" errors={errors.customer_contact} />
      </div>

      <h2 className="border-t border-stone-200 pt-5 text-lg font-semibold">Card message</h2>
      <p className="text-sm text-stone-600">
        Leave this part empty if the customer will fill it in through a form link.
      </p>
      <CardFields
        values={state.values}
        errors={errors}
        consentLabel="The customer read this notice and agreed."
      />

      <button disabled={pending} className={primaryButton}>
        {pending ? "Saving…" : cardId ? "Save draft" : "Create card"}
      </button>
      <p role="status" className={`text-sm ${state.saved ? "text-emerald-800" : "text-red-700"}`}>
        {!pending && (state.errors ? "Please fix the fields marked above." : state.message)}
      </p>
    </form>
  );
}
