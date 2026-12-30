import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { toContentValues } from "@/lib/card-content";
import { STATUS_LABELS, type CardStatus } from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";
import { DraftForm } from "../draft-form";
import { FormLink } from "./form-link";

export const metadata: Metadata = { title: "Card" };

export default async function CardPage({ params }: PageProps<"/dashboard/cards/[id]">) {
  await requireStaff();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: card, error } = await supabase
    .from("cards")
    .select(
      `id, order_reference, customer_contact, status, deactivated_at, form_token_hash,
      versions:card_versions!card_versions_card_id_fkey(recipient_name, sender_name, message,
        occasion, occasion_date, consent_at, updated_at)`,
    )
    .eq("id", id)
    .eq("versions.review_state", "draft")
    .maybeSingle();
  if (error) throw new Error("Could not load the card", { cause: error });
  if (!card) notFound();

  const status: CardStatus = card.deactivated_at ? "deactivated" : card.status;
  const draft = card.versions[0];

  return (
    <>
      <Link href="/dashboard" className="text-sm font-medium text-rose-700 underline">
        All cards
      </Link>
      <h1 className="mt-3 text-2xl font-semibold break-words">{card.order_reference}</h1>
      <p className="mt-1 text-stone-600">{STATUS_LABELS[status]}</p>
      {status === "draft" && draft && (
        <>
          <FormLink cardId={card.id} hasLink={card.form_token_hash !== null} />
          <DraftForm
            cardId={card.id}
            updatedAt={draft.updated_at}
            values={{
              ...toContentValues({ ...draft, consent: draft.consent_at !== null }),
              order_reference: card.order_reference,
              customer_contact: card.customer_contact ?? "",
            }}
          />
        </>
      )}
    </>
  );
}
