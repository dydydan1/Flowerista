import type { SupabaseClient } from "@supabase/supabase-js";

export const STATUS_LABELS = {
  draft: "Draft",
  pending_review: "Pending Review",
  approved: "Approved",
  ready_to_print: "Ready to Print",
  printed: "Printed",
  completed: "Delivered/Completed",
  deactivated: "Deactivated",
} as const;

export const OCCASION_LABELS = {
  birthday: "Birthday",
  anniversary: "Anniversary",
  valentines: "Valentine’s",
  thank_you: "Thank You",
  congratulations: "Congratulations",
  other: "Other",
} as const;

export type CardStatus = keyof typeof STATUS_LABELS;
export type Occasion = keyof typeof OCCASION_LABELS;

const dateTime = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});
export const formatDateTime = (value: string) => dateTime.format(new Date(value));

type CardRow = {
  id: string;
  order_reference: string;
  status: Exclude<CardStatus, "deactivated">;
  updated_at: string;
  deactivated_at: string | null;
  versions: { recipient_name: string | null; occasion: Occasion | null; review_state: string }[];
};

export type CardSummary = {
  id: string;
  orderReference: string;
  status: CardStatus;
  hasPendingEdit: boolean;
  recipientName: string | null;
  occasion: Occasion | null;
  updatedAt: string;
};

export const PAGE_SIZE = 25;

// cards and card_versions reference each other, so the embed names the foreign key.
const VERSIONS = "card_versions!card_versions_card_id_fkey";
const COLUMNS = `id, order_reference, status, updated_at, deactivated_at,
  versions:${VERSIONS}(recipient_name, occasion, review_state)`;

export function parseStatus(value: unknown): CardStatus | undefined {
  return typeof value === "string" && Object.hasOwn(STATUS_LABELS, value)
    ? (value as CardStatus)
    : undefined;
}

/** Newest activity first. Pending Review also lists live cards that have an edit waiting. */
export async function listCards(
  supabase: SupabaseClient,
  { status, search = "", page = 1 }: { status?: CardStatus; search?: string; page?: number },
): Promise<{ cards: CardSummary[]; hasNext: boolean }> {
  let query = supabase
    .from("cards")
    .select(status === "pending_review" ? `${COLUMNS}, pending:${VERSIONS}!inner(id)` : COLUMNS)
    .order("version_no", { referencedTable: "versions", ascending: false })
    .limit(1, { referencedTable: "versions" })
    // Old and refused versions must not name the card in the list.
    .in("versions.review_state", ["draft", "pending", "approved"]);

  if (status === "deactivated") query = query.not("deactivated_at", "is", null);
  else if (status) query = query.is("deactivated_at", null);

  if (status === "pending_review") query = query.eq("pending.review_state", "pending");
  else if (status && status !== "deactivated") query = query.eq("status", status);

  const term = search.trim();
  if (term) query = query.ilike("order_reference", `%${term.replace(/[\\%_]/g, "\\$&")}%`);

  const from = (page - 1) * PAGE_SIZE;
  const { data, error } = await query
    .order("updated_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE); // one extra row shows whether a next page exists
  if (error) throw new Error("Could not load cards", { cause: error });

  const rows = data as unknown as CardRow[];
  return {
    hasNext: rows.length > PAGE_SIZE,
    cards: rows.slice(0, PAGE_SIZE).map((row) => {
      const latest = row.versions[0];
      return {
        id: row.id,
        orderReference: row.order_reference,
        status: row.deactivated_at ? "deactivated" : row.status,
        hasPendingEdit: row.status !== "pending_review" && latest?.review_state === "pending",
        recipientName: latest?.recipient_name ?? null,
        occasion: latest?.occasion ?? null,
        updatedAt: row.updated_at,
      };
    }),
  };
}

export async function countPending(supabase: SupabaseClient) {
  const { count, error } = await supabase
    .from("cards")
    .select(`id, pending:${VERSIONS}!inner(id)`, { count: "exact", head: true })
    .is("deactivated_at", null)
    .eq("pending.review_state", "pending");
  if (error) throw new Error("Could not count pending cards", { cause: error });
  return count ?? 0;
}
