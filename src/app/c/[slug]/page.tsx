import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardView } from "@/components/card-view";
import { toContentValues } from "@/lib/card-content";
import { createClient } from "@/lib/supabase/server";
import { ScanCounter } from "./scan-counter";

export const metadata: Metadata = {
  // Says nothing about the card, because chat apps show this in link previews.
  title: { absolute: "A card for you" },
  description: null,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  // iPhones would otherwise turn numbers and dates in the message into links.
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export default async function PublicCardPage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: card, error } = await supabase.rpc("open_card", { p_slug: slug });
  if (error) throw new Error("Could not load the card", { cause: error });
  if (!card) notFound();

  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col px-4 pt-4">
      <main className="grid flex-1">
        <CardView {...toContentValues(card, true)} />
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-x-4 px-1 py-3">
        <p className="font-semibold break-words">{card.brand_name}</p>
        {card.cta_url && (
          <a
            href={card.cta_url}
            rel="noopener noreferrer nofollow"
            className="py-2 text-sm text-stone-600 underline underline-offset-4"
          >
            {card.cta_label}
          </a>
        )}
      </footer>
      <ScanCounter slug={slug} />
    </div>
  );
}
