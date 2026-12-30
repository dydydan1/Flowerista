import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { EMPTY_CONTENT } from "@/lib/card-content";
import { DraftForm } from "../draft-form";

export const metadata: Metadata = { title: "New card" };

export default async function NewCardPage() {
  await requireStaff();
  return (
    <>
      <h1 className="text-2xl font-semibold">New card</h1>
      <DraftForm
        cardId={null}
        values={{ ...EMPTY_CONTENT, order_reference: "", customer_contact: "" }}
      />
    </>
  );
}
