import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalAddressWarning } from "@/components/local-address-warning";
import { QrCode } from "@/components/qr-code";
import { requireStaff } from "@/lib/auth";
import { getPrintableCard } from "@/lib/printable-card";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Print sticker" };

export default async function PrintPage({ params }: PageProps<"/dashboard/cards/[id]/print">) {
  await requireStaff();
  const { id } = await params;
  const card = await getPrintableCard(id);
  if (!card) notFound();
  const supabase = await createClient();
  const { data: brand, error } = await supabase.from("brand_settings").select("brand_name").single();
  if (error) throw new Error("Could not load brand settings", { cause: error });

  return (
    <>
      {/* In the page, not a stylesheet, so other pages keep their normal paper size. */}
      <style>{"@page { size: 2in 2in; margin: 0 }"}</style>
      <div className="print:hidden">
        <Link
          href={`/dashboard/cards/${id}`}
          className="text-sm font-medium text-rose-700 underline"
        >
          Back to card
        </Link>
        <h1 className="mt-3 text-2xl font-semibold break-words">
          Print sticker for {card.orderReference}
        </h1>
        <p className="mt-2 mb-6 max-w-xl text-stone-600">
          The sticker is 2 × 2 inches. In the print window, choose 2 × 2 inch paper, no margins and
          100% scale. Scan one printed sticker with a phone before you attach it.
        </p>
      </div>
      <div className="w-fit border border-stone-300 print:border-0">
        <section
          aria-label="Sticker"
          className="flex size-[2in] flex-col items-center justify-between overflow-hidden bg-white px-[0.1in] py-[0.09in] text-center text-black"
        >
          {/* shortcut: brand name as text, replace with the logo once the shop sends the file. */}
          <p
            className={`line-clamp-2 leading-none font-semibold ${brand.brand_name.length > 20 ? "text-[7pt]" : "text-[11pt]"}`}
          >
            {brand.brand_name}
          </p>
          <QrCode value={card.url} className="size-[1.45in] shrink-0" />
          <p className="text-[10pt] leading-none font-medium">Scan me</p>
        </section>
      </div>
      <div className="mt-6 space-y-3 print:hidden">
        <PrintButton />
        <LocalAddressWarning url={card.url} />
      </div>
    </>
  );
}
