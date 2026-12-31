import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { anon, cleanUp, newCard, newVersion, service, signedIn } from "./local-supabase";

vi.mock("server-only", () => ({}));

let staff: SupabaseClient;
beforeAll(async () => {
  staff = (await signedIn("staff", { staff: true })).client;
});
afterAll(cleanUp);

const open = async (p_slug: string) => (await anon.rpc("open_card", { p_slug })).data;
const scan = (p_slug: string, client = anon) => client.rpc("count_scan", { p_slug });
const row = async (id: string) =>
  (await service.from("cards").select("*").eq("id", id).single()).data!;

async function versionId(cardId: string, review_state: string) {
  const { data } = await service
    .from("card_versions")
    .select("id")
    .match({ card_id: cardId, review_state })
    .single();
  return data!.id as string;
}

async function waitingCard(name: string) {
  const card = await newCard(name, { status: "pending_review", customer_contact: "0917" });
  await newVersion(card.id, { review_state: "pending" });
  return card;
}

async function liveCard(name: string) {
  const card = await waitingCard(name);
  await staff.rpc("approve_version", { p_version_id: await versionId(card.id, "pending") });
  return card;
}

test("shows only the approved version, with nothing internal", async () => {
  const card = await waitingCard("public");
  expect(await open(card.public_slug)).toBeNull();
  await staff.rpc("approve_version", { p_version_id: await versionId(card.id, "pending") });

  const shown = await open(card.public_slug);
  expect(shown).toMatchObject({ recipient_name: "Ana", message: "Happy birthday 🌷\nLove, Ben" });
  expect(Object.keys(shown).sort()).toEqual([
    "brand_name",
    "cta_label",
    "cta_url",
    "font_id",
    "message",
    "occasion",
    "occasion_date",
    "recipient_name",
    "sender_name",
    "template_id",
  ]);

  await staff.rpc("revise_version", {
    p_version_id: await versionId(card.id, "approved"),
    p_content: {
      recipient_name: "Ana",
      message: "New",
      occasion: "other",
      template_id: "garden",
      font_id: "lora",
    },
  });
  expect((await open(card.public_slug)).message).toContain("Happy birthday");
  await staff.rpc("approve_version", { p_version_id: await versionId(card.id, "pending") });
  expect((await open(card.public_slug)).message).toBe("New");
});

test("a deactivated card and a wrong slug give the same empty answer", async () => {
  const card = await liveCard("off");
  await service
    .from("cards")
    .update({ deactivated_at: new Date().toISOString() })
    .eq("id", card.id);
  for (const slug of [card.public_slug, card.id, "", "%", "x".repeat(22)])
    expect(await open(slug)).toBeNull();
  await scan(card.public_slug);
  expect((await row(card.id)).scan_count).toBe(0);
});

test("counts every scan, but not staff, and does not look like an edit", async () => {
  const card = await liveCard("scan");
  const before = await row(card.id);
  await Promise.all(Array.from({ length: 5 }, () => scan(card.public_slug)));
  expect((await scan(card.public_slug, staff)).error).toBeNull();
  const after = await row(card.id);
  expect(after.scan_count).toBe(5);
  expect(after.last_scanned_at).not.toBeNull();
  expect(after.updated_at).toBe(before.updated_at);
});

test("an unapproved card cannot be scanned", async () => {
  const card = await waitingCard("early");
  await scan(card.public_slug);
  expect((await row(card.id)).scan_count).toBe(0);
});

test("the QR address prefers SITE_URL, then the Vercel production address", async () => {
  const { cardUrl } = await import("@/lib/site-url");
  vi.stubEnv("SITE_URL", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  expect(cardUrl("a-_b")).toBe("http://localhost:3000/c/a-_b");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "flowerista.vercel.app");
  expect(cardUrl("a-_b")).toBe("https://flowerista.vercel.app/c/a-_b");
  vi.stubEnv("SITE_URL", "https://cards.example.com");
  expect(cardUrl("a-_b")).toBe("https://cards.example.com/c/a-_b");
  vi.unstubAllEnvs();
});
