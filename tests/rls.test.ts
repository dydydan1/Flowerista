// Checks the real access rules against the local Supabase stack (npm run db:start).
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const status = JSON.parse(
  execSync("npx supabase status -o json", { stdio: ["ignore", "pipe", "ignore"] }).toString(),
);
const url: string = status.API_URL;
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("These tests write data, so they only run against local Supabase");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, status.SECRET_KEY, options);
const anon = createClient(url, status.PUBLISHABLE_KEY, options);

const tables = ["profiles", "cards", "card_versions", "message_suggestions", "brand_settings"];
const run = randomUUID();
const userIds: string[] = [];
let staff: SupabaseClient;
let outsider: SupabaseClient;
let staffId: string;
let cardId: string;

const complete = {
  recipient_name: "Ana",
  message: "Happy birthday 🌷\nLove, Ben",
  occasion: "birthday",
  template_id: "t",
  font_id: "f",
  consent_at: new Date().toISOString(),
  submitted_at: new Date().toISOString(),
};

async function signedIn(name: string) {
  const email = `${name}-${run}@example.test`;
  const password = randomUUID();
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  userIds.push(data.user.id);
  const client = createClient(url, status.PUBLISHABLE_KEY, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { client, id: data.user.id };
}

async function newCard(suffix: string) {
  const { data, error } = await service
    .from("cards")
    .insert({ order_reference: `${suffix}-${run}` })
    .select()
    .single();
  if (error) throw error;
  return data;
}

beforeAll(async () => {
  const member = await signedIn("staff");
  staff = member.client;
  staffId = member.id;
  outsider = (await signedIn("outsider")).client;
  const { error } = await service.from("profiles").insert({ id: staffId, display_name: "Test" });
  if (error) throw error;
  cardId = (await newCard("main")).id;
  const version = await service
    .from("card_versions")
    .insert({ card_id: cardId, version_no: 1, review_state: "pending", ...complete });
  if (version.error) throw version.error;
});

afterAll(async () => {
  await service.from("cards").delete().like("order_reference", `%${run}`);
  for (const id of userIds) await service.auth.admin.deleteUser(id);
});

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
      .insert({ id: userIds[1], display_name: "Intruder" });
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

    expect((await change(outsider, userIds[1])).data).toEqual([]);
    expect((await change(staff, userIds[1])).error?.code).toBe("42501");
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
