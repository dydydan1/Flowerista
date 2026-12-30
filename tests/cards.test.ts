import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, test } from "vitest";
import { countPending, listCards, PAGE_SIZE, parseStatus } from "@/lib/cards";
import { cleanUp, newCard, newVersion, run, service, signedIn } from "./local-supabase";

let staff: SupabaseClient;
const deactivated_at = new Date().toISOString();
const approved = { review_state: "approved", approved_at: new Date().toISOString() };

const names = async (options: Parameters<typeof listCards>[1]) =>
  (await listCards(staff, { search: run, ...options })).cards
    .map((card) => card.orderReference.replace(`-${run}`, ""))
    .sort();

beforeAll(async () => {
  staff = (await signedIn("staff", { staff: true })).client;
  await newCard("draft");
  await newVersion((await newCard("pending", { status: "pending_review" })).id, {
    review_state: "pending",
  });
  const edited = await newCard("edited", { status: "printed" });
  await newVersion(edited.id, approved);
  await newVersion(edited.id, { version_no: 2, review_state: "pending", recipient_name: "Bea" });
  await newVersion((await newCard("printed", { status: "printed" })).id, approved);
  await newVersion(
    (await newCard("off", { status: "pending_review", deactivated_at })).id,
    { review_state: "pending" },
  );
});

afterAll(cleanUp);

test("each filter lists the right cards", async () => {
  expect(await names({})).toEqual(["draft", "edited", "off", "pending", "printed"]);
  expect(await names({ status: "draft" })).toEqual(["draft"]);
  expect(await names({ status: "pending_review" })).toEqual(["edited", "pending"]);
  expect(await names({ status: "printed" })).toEqual(["edited", "printed"]);
  expect(await names({ status: "deactivated" })).toEqual(["off"]);
});

test("a live card with a waiting edit keeps its status and shows the newest version", async () => {
  const { cards } = await listCards(staff, { search: `edited-${run}` });
  expect(cards).toMatchObject([{ status: "printed", hasPendingEdit: true, recipientName: "Bea" }]);
});

test("search ignores case and treats % and _ as plain text", async () => {
  expect(await names({ search: `PRINTED-${run.toUpperCase()}` })).toEqual(["printed"]);
  expect(await names({ search: `%-${run}` })).toEqual([]);
  expect(await names({ search: `draf_-${run}` })).toEqual([]);
});

test("the badge counts new cards and edits, but not deactivated cards", async () => {
  const before = await countPending(staff);
  await service.from("cards").update({ deactivated_at }).eq("order_reference", `edited-${run}`);
  expect(await countPending(staff)).toBe(before - 1);
  await service
    .from("cards")
    .update({ deactivated_at: null })
    .eq("order_reference", `edited-${run}`);
  expect(await countPending(staff)).toBe(before);
});

test("pages do not overlap, and a page past the end is empty", async () => {
  const { error } = await service
    .from("cards")
    .insert(
      Array.from({ length: PAGE_SIZE + 1 }, (_, i) => ({ order_reference: `page${i}-x-${run}` })),
    );
  expect(error).toBeNull();
  const [one, two, far] = await Promise.all(
    [1, 2, 99].map((page) => listCards(staff, { search: `-x-${run}`, page })),
  );
  expect([one.cards.length, one.hasNext]).toEqual([PAGE_SIZE, true]);
  expect([two.cards.length, two.hasNext]).toEqual([1, false]);
  expect(one.cards.map((card) => card.id)).not.toContain(two.cards[0].id);
  expect(far.cards).toEqual([]);
});

test("unknown statuses in the URL are ignored", () => {
  expect(["printed", "nope", "toString", undefined].map(parseStatus)).toEqual([
    "printed",
    undefined,
    undefined,
    undefined,
  ]);
});
