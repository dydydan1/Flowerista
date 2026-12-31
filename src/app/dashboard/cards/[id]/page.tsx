import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CardEditor } from "@/components/card-editor";
import { CardView } from "@/components/card-view";
import { requireStaff } from "@/lib/auth";
import { toContentValues } from "@/lib/card-content";
import { STATUS_LABELS, type CardStatus } from "@/lib/cards";
import { cardUrl } from "@/lib/site-url";
import { listSuggestions } from "@/lib/suggestions";
import { createClient } from "@/lib/supabase/server";
import { saveDraft, submitCard } from "../actions";
import { CardActive } from "./card-active";
import { CardQr } from "./card-qr";
import { PrivateLink } from "./private-link";
import { Review, StatusSteps, type ReviewVersion } from "./review";

export const metadata: Metadata = { title: "Card" };

export default async function CardPage({ params }: PageProps<"/dashboard/cards/[id]">) {
  await requireStaff();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: card, error }, suggestions] = await Promise.all([
    supabase
      .from("cards")
      .select(
        `id, order_reference, customer_contact, status, deactivated_at, form_token_hash, edit_token_hash,
        public_slug, scan_count, last_scanned_at,
        versions:card_versions!card_versions_card_id_fkey(id, version_no, review_state, rejection_note,
          recipient_name, sender_name, message, occasion, occasion_date, template_id, font_id,
          consent_at, updated_at)`,
      )
      .eq("id", id)
      .order("version_no", { referencedTable: "versions", ascending: false })
      .maybeSingle(),
    listSuggestions(supabase),
  ]);
  if (error) throw new Error("Could not load the card", { cause: error });
  if (!card) notFound();

  const status: CardStatus = card.deactivated_at ? "deactivated" : card.status;
  const find = (state: string) => card.versions.find((v) => v.review_state === state);
  const forReview = (version: (typeof card.versions)[number] | undefined): ReviewVersion | undefined =>
    version && { id: version.id, content: toContentValues(version, true) };
  const draft = find("draft");
  const waiting = forReview(find("pending"));
  const approved = find("approved");
  const live = forReview(approved);
  const rejected = find("rejected");
  // Worth showing only until a newer version is sent or approved.
  const showRejection =
    rejected && !waiting && rejected.version_no > (approved?.version_no ?? 0);
  const shown = waiting ?? live;

  return (
    <>
      <Link href="/dashboard" className="text-sm font-medium text-rose-700 underline">
        All cards
      </Link>
      <h1 className="mt-3 text-2xl font-semibold break-words">{card.order_reference}</h1>
      <div className="mt-1 mb-6 space-y-1 break-words text-stone-600">
        <p>
          {STATUS_LABELS[status]}
          {waiting && live && ", with an edit waiting for review"}
        </p>
        {card.customer_contact && status !== "draft" && <p>Contact: {card.customer_contact}</p>}
      </div>
      {showRejection && (
        <div className="mb-8 max-w-xl rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="font-medium">
            {live ? "The last edit was rejected" : "This card was rejected and is a draft again"}
          </p>
          {rejected.rejection_note && (
            <p className="mt-1 break-words whitespace-pre-wrap">{rejected.rejection_note}</p>
          )}
        </div>
      )}
      {status === "deactivated" ? (
        <>
          <CardActive cardId={card.id} active={false} />
          {shown && (
            <div className="max-w-md">
              <CardView {...shown.content} />
            </div>
          )}
        </>
      ) : draft ? (
        <>
          <PrivateLink kind="form" cardId={card.id} hasLink={card.form_token_hash !== null} />
          <CardEditor
            staff
            initial={{
              ...toContentValues(draft, draft.consent_at !== null),
              order_reference: card.order_reference,
              customer_contact: card.customer_contact ?? "",
            }}
            initialUpdatedAt={draft.updated_at}
            suggestions={suggestions}
            saveLabel="Save draft"
            consentLabel="The customer read this notice and agreed."
            save={saveDraft.bind(null, card.id, false)}
            check={saveDraft.bind(null, card.id, true)}
            submit={submitCard.bind(null, card.id)}
          />
        </>
      ) : (
        <>
          {live && (
            <>
              <CardQr
                cardId={card.id}
                url={cardUrl(card.public_slug)}
                scanCount={card.scan_count}
                lastScannedAt={card.last_scanned_at}
              />
              <StatusSteps cardId={card.id} status={status} />
            </>
          )}
          <Review
            key={shown?.id} // A new version starts with the editor and note closed.
            waiting={waiting}
            live={live}
            suggestions={suggestions}
          />
          <div className="mt-8">
            {live && (
              <PrivateLink kind="edit" cardId={card.id} hasLink={card.edit_token_hash !== null} />
            )}
            <CardActive cardId={card.id} active />
          </div>
        </>
      )}
    </>
  );
}
