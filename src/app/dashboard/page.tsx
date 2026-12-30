import type { Metadata } from "next";
import Link from "next/link";
import { field, primaryButton, secondaryButton } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import {
  countPending,
  listCards,
  OCCASION_LABELS,
  parseStatus,
  STATUS_LABELS,
  type CardStatus,
} from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cards" };

const STATUS_COLORS: Record<CardStatus, string> = {
  draft: "bg-stone-200 text-stone-800",
  pending_review: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  ready_to_print: "bg-sky-100 text-sky-900",
  printed: "bg-indigo-100 text-indigo-900",
  completed: "bg-stone-800 text-white",
  deactivated: "bg-red-100 text-red-900",
};

const badge = "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function CardsPage({ searchParams }: PageProps<"/dashboard">) {
  await requireStaff();
  const params = await searchParams;
  const status = parseStatus(first(params.status));
  const search = (first(params.q) ?? "").trim().slice(0, 64);
  const page = Math.min(Math.max(Number.parseInt(first(params.page) ?? "", 10) || 1, 1), 10_000);

  const supabase = await createClient();
  const [{ cards, hasNext }, pending] = await Promise.all([
    listCards(supabase, { status, search, page }),
    countPending(supabase),
  ]);

  const href = (next: { status?: CardStatus; page?: number }) => {
    const query = new URLSearchParams();
    if (next.status) query.set("status", next.status);
    if (search) query.set("q", search);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    return query.size ? `/dashboard?${query}` : "/dashboard";
  };

  const filters: [CardStatus | undefined, string][] = [
    [undefined, "All"],
    ...(Object.entries(STATUS_LABELS) as [CardStatus, string][]),
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Cards</h1>
        <Link href="/dashboard/cards/new" className={primaryButton}>
          New card
        </Link>
      </div>

      <form action="/dashboard" role="search" className="mt-5 flex items-end gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <label className="block w-full max-w-sm text-sm font-medium">
          Order reference
          <input
            key={search}
            name="q"
            type="search"
            defaultValue={search}
            maxLength={64}
            className={field}
          />
        </label>
        <button className={secondaryButton}>Search</button>
      </form>

      <nav aria-label="Filter by status" className="mt-5 flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <Link
            key={label}
            href={href({ status: value })}
            aria-current={status === value ? "page" : undefined}
            className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-100 aria-[current=page]:border-stone-900 aria-[current=page]:bg-stone-900 aria-[current=page]:text-white"
          >
            {label}
            {value === "pending_review" && pending > 0 && (
              <span className="ml-1.5 rounded-full bg-rose-700 px-1.5 py-0.5 text-xs font-semibold text-white">
                {pending}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </Link>
        ))}
      </nav>

      {cards.length === 0 ? (
        <p className="mt-10 text-stone-600">
          {search || status || page > 1 ? (
            <>
              No cards match.{" "}
              <Link href="/dashboard" className="font-medium text-rose-700 underline">
                Show all cards
              </Link>
            </>
          ) : (
            "No cards yet."
          )}
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
          {cards.map((card) => (
            <li
              key={card.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <Link
                  href={`/dashboard/cards/${card.id}`}
                  className="font-medium break-words underline-offset-4 hover:underline"
                >
                  {card.orderReference}
                </Link>
                <p className="text-sm break-words text-stone-600">
                  {card.recipientName ? `For ${card.recipientName}` : "No recipient yet"}
                  {card.occasion && `, ${OCCASION_LABELS[card.occasion]}`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {card.hasPendingEdit && (
                  <span className={`${badge} ${STATUS_COLORS.pending_review}`}>Pending edit</span>
                )}
                <span className={`${badge} ${STATUS_COLORS[card.status]}`}>
                  {STATUS_LABELS[card.status]}
                </span>
                <time dateTime={card.updatedAt} className="text-sm text-stone-600">
                  {dateFormat.format(new Date(card.updatedAt))}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || hasNext) && (
        <nav aria-label="Pages" className="mt-5 flex items-center gap-3 text-sm">
          {page > 1 && (
            <Link href={href({ status, page: page - 1 })} className={secondaryButton}>
              Previous
            </Link>
          )}
          <span>Page {page}</span>
          {hasNext && (
            <Link href={href({ status, page: page + 1 })} className={secondaryButton}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
