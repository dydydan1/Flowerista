import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Petals } from "@/components/blossom";
import { LocalAddressWarning } from "@/components/local-address-warning";
import { QrCode } from "@/components/qr-code";
import { requireStaff } from "@/lib/auth";
import { SCRIPT_FONT } from "@/lib/card-fonts";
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
      {/* Netlify's free plan floats a badge over every page; keep it off the paper only. */}
      <style>{"@media print { body > iframe { display: none !important } }"}</style>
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
          100% scale, and print in color. Scan one printed sticker with a phone before you attach it.
        </p>
      </div>
      <div className="w-fit border border-stone-300 print:border-0">
        <section
          aria-label="Sticker"
          className="relative isolate flex size-[2in] flex-col items-center overflow-hidden pt-[0.05in] text-white [print-color-adjust:exact]"
        >
          {/* An SVG fill prints even when the browser leaves out background colors. */}
          <svg viewBox="0 0 200 200" aria-hidden className="absolute inset-0 -z-10 size-full">
            <rect width="200" height="200" fill="#9f1239" />
            <g fill="#c8375f">
              {[
                "translate(-22 146) scale(.62)",
                "translate(158 148) scale(.6)",
                "translate(-14 -14) scale(.4)",
                "translate(174 -14) scale(.4)",
                "translate(-13 72) scale(.26)",
                "translate(187 82) scale(.26)",
              ].map((place) => (
                <g key={place} transform={place}>
                  <Petals />
                </g>
              ))}
            </g>
          </svg>
          <QrCode value={card.url} className="size-[1.68in] shrink-0" />
          {/* shortcut: brand name as text, replace with the logo once the shop sends the file. */}
          <div className="flex w-full flex-1 items-center justify-between gap-[0.08in] px-[0.16in] leading-none">
            <p
              className={`line-clamp-2 min-w-0 wrap-anywhere ${brand.brand_name.length > 16 ? "text-[6.5pt] font-semibold" : `text-[14pt] font-bold ${SCRIPT_FONT}`}`}
            >
              {brand.brand_name}
            </p>
            <p className="shrink-0 text-[8pt] font-semibold">Scan me</p>
          </div>
        </section>
      </div>
      <div className="mt-6 space-y-3 print:hidden">
        <PrintButton />
        <LocalAddressWarning url={card.url} />
      </div>
    </>
  );
}
