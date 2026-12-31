import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, test } from "vitest";
import { anon, cleanUp, newCard, newVersion, service, signedIn } from "./local-supabase";

let staff: SupabaseClient;
let outsider: SupabaseClient;

const content = {
  recipient_name: "Bea",
  message: "Changed",
  occasion: "birthday",
  template_id: "garden",
  font_id: "lora",
  consent: true,
};

beforeAll(async () => {
  staff = (await signedIn("staff", { staff: true })).client;
  outsider = (await signedIn("outsider")).client;
});
afterAll(cleanUp);

const versions = async (id: string) =>
  (await service.from("card_versions").select("*").eq("card_id", id).order("version_no")).data!;
const states = async (id: string) => (await versions(id)).map((v) => v.review_state);
const newest = async (id: string) => (await versions(id)).at(-1)!.id as string;
const card = async (id: string) =>
  (await service.from("cards").select("*").eq("id", id).single()).data!;
const link = (p_card_id: string, client = staff) => client.rpc("new_edit_link", { p_card_id });
const open = async (p_token: string) => (await anon.rpc("open_edit", { p_token })).data;
const submit = (p_token: string, p_expected: string, p_content: object = content) =>
  anon.rpc("submit_edit", { p_token, p_content, p_expected });
const setActive = (p_card_id: string, p_active: boolean, client = staff) =>
  client.rpc("set_card_active", { p_card_id, p_active });

async function waitingCard(name: string) {
  const { id } = await newCard(name, { status: "pending_review", customer_contact: "0917" });
  await newVersion(id, { review_state: "pending" });
  return id as string;
}

async function liveCard(name: string) {
  const id = await waitingCard(name);
  await staff.rpc("approve_version", { p_version_id: await newest(id) });
  const { data: token } = await link(id);
  return { id, token: token as string };
}

test("only staff can make an edit link, and only for an approved card", async () => {
  const id = await waitingCard("early");
  expect((await link(id)).error?.message).toBe("not_editable");
  for (const client of [anon, outsider]) {
    expect((await link(id, client)).error?.code).toBe("42501");
    expect((await setActive(id, false, client)).error?.code).toBe("42501");
  }
});

test("the link opens its own card without contact details, and the public slug does not", async () => {
  const { id, token } = await liveCard("open");
  expect(token).toMatch(/^[\w-]{43}$/);
  const opened = await open(token);
  expect(opened).toMatchObject({ recipient_name: "Ana", waiting: false, note: null });
  expect(JSON.stringify(opened)).not.toContain("0917");
  const { public_slug, edit_token_hash } = await card(id);
  expect(edit_token_hash).toBe(createHash("sha256").update(token).digest("hex"));
  for (const wrong of [public_slug, edit_token_hash, "", "x".repeat(43)])
    expect(await open(wrong)).toBeNull();
  expect((await anon.rpc("open_form", { p_token: token })).data).toBeNull();
});

test("a customer edit waits for review while the approved card stays live", async () => {
  const { id, token } = await liveCard("edit");
  const { live_version_id, public_slug } = await card(id);
  const { updated_at } = await open(token);
  expect((await submit(token, updated_at, { ...content, consent: false })).error?.message).toBe(
    "consent_required",
  );
  expect((await submit(token, updated_at, { ...content, message: "" })).error?.code).toBe("23514");
  expect((await submit(token, updated_at)).error).toBeNull();
  expect(await card(id)).toMatchObject({ status: "approved", live_version_id });
  expect((await anon.rpc("open_card", { p_slug: public_slug })).data.recipient_name).toBe("Ana");

  // An old copy of the page cannot overwrite the change, but a fresh one can improve it.
  expect((await submit(token, updated_at)).error?.message).toBe("stale_draft");
  const again = await open(token);
  expect(again).toMatchObject({ recipient_name: "Bea", waiting: true });
  expect((await submit(token, again.updated_at)).error).toBeNull();
  expect(await states(id)).toEqual(["approved", "superseded", "pending"]);
  expect((await versions(id))[2].submitted_by).toBeNull();
});

test("after a rejected edit the customer continues from it and sees the note", async () => {
  const { id, token } = await liveCard("rejected");
  await submit(token, (await open(token)).updated_at);
  await staff.rpc("reject_version", { p_version_id: await newest(id), p_note: "Wrong name" });
  const opened = await open(token);
  expect(opened).toMatchObject({ message: "Changed", note: "Wrong name", waiting: false });
  expect((await submit(token, opened.updated_at)).error).toBeNull();
  expect(await states(id)).toEqual(["approved", "rejected", "pending"]);
});

test("recovering the link replaces the lost one", async () => {
  const { id, token } = await liveCard("recover");
  const { updated_at } = await open(token);
  const { data: next } = await link(id);
  expect(await open(token)).toBeNull();
  expect((await submit(token, updated_at)).error?.message).toBe("not_editable");
  expect(await open(next)).not.toBeNull();
});

test("deactivating hides everything, and reactivating brings back the same card", async () => {
  const { id, token } = await liveCard("toggle");
  await staff.rpc("move_card", { p_card_id: id, p_from: "approved", p_to: "printed" });
  const { public_slug, live_version_id } = await card(id);
  const { updated_at } = await open(token);
  const shown = async () => (await anon.rpc("open_card", { p_slug: public_slug })).data;

  expect((await setActive(id, false)).error).toBeNull();
  expect((await setActive(id, false)).error?.message).toBe("card_changed");
  expect(await shown()).toBeNull();
  expect(await open(token)).toBeNull();
  expect((await submit(token, updated_at)).error?.message).toBe("not_editable");
  expect((await link(id)).error?.message).toBe("not_editable");

  expect((await setActive(id, true)).error).toBeNull();
  expect(await card(id)).toMatchObject({ status: "printed", public_slug, live_version_id });
  expect(await shown()).not.toBeNull();
  expect(await open(token)).not.toBeNull();
});

test("the daily cleanup deletes only drafts untouched for 30 days", () => {
  // Rolled back, so it never deletes real drafts in the local database.
  const sql = `begin;
    insert into public.cards (order_reference, status, updated_at) values
      ('cleanup-old', 'draft', now() - interval '31 days'),
      ('cleanup-new', 'draft', now() - interval '29 days'),
      ('cleanup-sent', 'pending_review', now() - interval '90 days'),
      ('cleanup-done', 'completed', now() - interval '900 days');
    insert into public.card_versions (card_id, version_no)
      select id, 1 from public.cards where order_reference = 'cleanup-old';
    select private.delete_old_drafts();
    select order_reference from public.cards where order_reference like 'cleanup-%' order by 1;
    select command from cron.job where jobname = 'delete-old-drafts' and active;
    rollback;`;
  const output = execFileSync(
    "docker",
    ["exec", "supabase_db_flowerista", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql],
    { encoding: "utf8" },
  );
  expect(output.trim().split(/\s*\n\s*/).filter(Boolean)).toEqual([
    "cleanup-done",
    "cleanup-new",
    "cleanup-sent",
    "select private.delete_old_drafts()",
  ]);
});
