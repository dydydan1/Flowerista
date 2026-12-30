// Checks the real access rules against the local Supabase stack (npm run db:start).
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  anon,
  cleanUp,
  complete,
  newCard,
  newVersion,
  run,
  service,
  signedIn,
} from "./local-supabase";

const tables = ["profiles", "cards", "card_versions", "message_suggestions", "brand_settings"];
let staff: SupabaseClient;
let outsider: SupabaseClient;
let staffId: string;
let outsiderId: string;
let cardId: string;

beforeAll(async () => {
  ({ client: staff, id: staffId } = await signedIn("staff", { staff: true }));
  ({ client: outsider, id: outsiderId } = await signedIn("outsider"));
  cardId = (await newCard("main")).id;
  await newVersion(cardId, { review_state: "pending" });
});

afterAll(cleanUp);

describe("who can read", () => {
  test.each(tables)("signed-out visitors are refused on %s", async (table) => {
    const { data, error } = await anon.from(table).select("*");
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
  });

  test.each(tables)("a signed-in non-staff user sees no rows in %s", async (table) => {
    const { data, error } = await outsider.from(table).select("*");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  test.each(tables)("staff can read %s", async (table) => {
    const { data, error } = await staff.from(table).select("*");
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
  });
});

describe("who can write", () => {
  test("nobody can sign themselves up", async () => {
    const { error } = await anon.auth.signUp({
      email: `new-${run}@example.test`,
      password: randomUUID(),
    });
    expect(error?.code).toBe("signup_disabled");
  });

  test("a non-staff user cannot make themselves staff", async () => {
    const { error } = await outsider
      .from("profiles")
      .insert({ id: outsiderId, display_name: "Intruder" });
    expect(error?.code).toBe("42501");
  });

  test("staff cannot approve or change cards by writing to the tables", async () => {
    const card = await staff.from("cards").update({ status: "approved" }).eq("id", cardId);
    const version = await staff
      .from("card_versions")
      .update({ message: "changed" })
      .eq("card_id", cardId);
    expect([card.error?.code, version.error?.code]).toEqual(["42501", "42501"]);
  });

  test("only staff can update brand settings, and only under their own name", async () => {
    const before = await service.from("brand_settings").select("cta_label").single();
    const change = (client: SupabaseClient, by: string) =>
      client
        .from("brand_settings")
        .update({ cta_label: before.data!.cta_label, updated_by: by })
        .eq("id", true)
        .select();

    expect((await change(outsider, outsiderId)).data).toEqual([]);
    expect((await change(staff, outsiderId)).error?.code).toBe("42501");
    expect((await change(staff, staffId)).data).toHaveLength(1);
  });
});

describe("card integrity", () => {
  test("slugs are long, URL-safe and permanent", async () => {
    const card = await newCard("slug");
    expect(card.public_slug).toMatch(/^[\w-]{22}$/);
    const { error } = await service
      .from("cards")
      .update({ public_slug: "guessable" })
      .eq("id", card.id);
    expect(error?.message).toContain("public_slug cannot change");
  });

  test("one card per order, ignoring case and spaces", async () => {
    await newCard("dup");
    const { error } = await service
      .from("cards")
      .insert({ order_reference: ` DUP-${run.toUpperCase()} ` });
    expect(error?.code).toBe("23505");
  });

  test("a card can have only one open version", async () => {
    const { error } = await service
      .from("card_versions")
      .insert({ card_id: cardId, version_no: 2 });
    expect(error?.code).toBe("23505");
  });

  test("an incomplete version cannot be submitted, and 500 characters is the limit", async () => {
    const card = await newCard("limits");
    const submit = (change: object) =>
      service.from("card_versions").insert({
        card_id: card.id,
        version_no: 1,
        review_state: "pending",
        ...complete,
        ...change,
      });

    for (const bad of [{ consent_at: null }, { message: " \n " }, { message: "🌷".repeat(501) }]) {
      expect((await submit(bad)).error?.code).toBe("23514");
    }
    expect((await submit({ message: "🌷".repeat(500) })).error).toBeNull();
  });

  test("a card cannot show another card's version", async () => {
    const other = await newCard("other");
    const { data: version } = await service
      .from("card_versions")
      .select("id")
      .eq("card_id", cardId)
      .single();
    const { error } = await service
      .from("cards")
      .update({ live_version_id: version!.id })
      .eq("id", other.id);
    expect(error?.code).toBe("23503");
  });
});
