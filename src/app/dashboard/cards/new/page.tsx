import type { Metadata } from "next";
import { CardEditor } from "@/components/card-editor";
import { requireStaff } from "@/lib/auth";
import { EMPTY_CONTENT } from "@/lib/card-content";
import { listSuggestions } from "@/lib/suggestions";
import { createClient } from "@/lib/supabase/server";
import { createCard } from "../actions";

export const metadata: Metadata = { title: "New card" };

export default async function NewCardPage() {
  await requireStaff();
  const suggestions = await listSuggestions(await createClient());
  return (
    <>
      <h1 className="text-2xl font-semibold">New card</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Only the order reference is needed now. Leave the message empty if the customer will fill
        it in through a form link.
      </p>
      <CardEditor
        staff
        initial={{ ...EMPTY_CONTENT, order_reference: "", customer_contact: "" }}
        suggestions={suggestions}
        saveLabel="Create card"
        consentLabel="The customer read this notice and agreed."
        save={createCard}
      />
    </>
  );
}
