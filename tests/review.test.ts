import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, test } from "vitest";
import { listCards } from "@/lib/cards";
import { anon, cleanUp, newCard, newVersion, run, service, signedIn } from "./local-supabase";

let staff: SupabaseClient;
let staffId: string;
let outsider: SupabaseClient;

const content = {
  recipient_name: "Bea",
  message: "Corrected",
  occasion: "birthday",
  template_id: "garden",
  font_id: "lora",
};

beforeAll(async () => {
  ({ client: staff, id: staffId } = await signedIn("staff", { staff: true }));
  outsider = (await signedIn("outsider")).client;
});
afterAll(cleanUp);

const versions = async (id: string) =>
  (await service.from("card_versions").select("*").eq("card_id", id).order("version_no")).data!;
const card = async (id: string) =>
  (await service.from("cards").select("*").eq("id", id).single()).data!;
const states = async (id: string) => (await versions(id)).map((v) => v.review_state);

async function waitingCard(name: string) {
  const { id } = await newCard(name, { status: "pending_review" });
  await newVersion(id, { review_state: "pending" });
  return { id: id as string, version: (await versions(id))[0].id as string };
}
const approve = (p_version_id: string, client = staff) =>
  client.rpc("approve_version", { p_version_id });
const reject = (p_version_id: string, p_note = "", client = staff) =>
  client.rpc("reject_version", { p_version_id, p_note });
const revise = (p_version_id: string, p_content: object = content, client = staff) =>
  client.rpc("revise_version", { p_version_id, p_content });
const move = (p_card_id: string, p_from: string, p_to: string, client = staff) =>
  client.rpc("move_card", { p_card_id, p_from, p_to });

test("approving makes the version live and records who approved it", async () => {
  const { id, version } = await waitingCard("approve");
  expect((await approve(version)).error).toBeNull();
  expect(await card(id)).toMatchObject({ status: "approved", live_version_id: version });
  expect(await versions(id)).toMatchObject([{ review_state: "approved", approved_by: staffId }]);
  expect((await approve(version)).error?.message).toBe("card_changed");
});

test("only staff can review or move cards", async () => {
  const { id, version } = await waitingCard("guarded");
  for (const client of [anon, outsider]) {
    expect((await approve(version, client)).error?.code).toBe("42501");
    expect((await reject(version, "", client)).error?.code).toBe("42501");
    expect((await revise(version, content, client)).error?.code).toBe("42501");
    expect((await move(id, "approved", "printed", client)).error?.code).toBe("42501");
  }
  expect(await states(id)).toEqual(["pending"]);
});

test("a correction replaces the waiting version, so the old copy cannot be approved", async () => {
  const { id, version } = await waitingCard("correct");
  expect((await revise(version)).error).toBeNull();
  const [original, corrected] = await versions(id);
  expect(original).toMatchObject({ review_state: "superseded", recipient_name: "Ana" });
  expect(corrected).toMatchObject({
    review_state: "pending",
    message: "Corrected",
    submitted_by: staffId,
    consent_at: original.consent_at,
  });
  expect((await card(id)).status).toBe("pending_review");
  expect((await approve(version)).error?.message).toBe("card_changed");
  expect((await approve(corrected.id)).error).toBeNull();
});

test("an incomplete correction is refused and the waiting version stays", async () => {
  const { id, version } = await waitingCard("incomplete");
  expect((await revise(version, { ...content, message: "" })).error?.code).toBe("23514");
  expect(await states(id)).toEqual(["pending"]);
});

test("the approved version stays live while an edit waits, until the edit is approved", async () => {
  const { id, version } = await waitingCard("live");
  await approve(version);
  await move(id, "approved", "printed");
  const { public_slug } = await card(id);

  await revise(version);
  expect(await card(id)).toMatchObject({ status: "printed", live_version_id: version });
  expect(await states(id)).toEqual(["approved", "pending"]);
  // A second edit from the same old page must not replace the one waiting.
  expect((await revise(version)).error?.message).toBe("card_changed");

  const edit = (await versions(id))[1].id;
  await approve(edit);
  expect(await card(id)).toMatchObject({ status: "printed", live_version_id: edit, public_slug });
  expect(await states(id)).toEqual(["superseded", "approved"]);
});

test("rejecting an edit keeps the live version, and the list shows the live names", async () => {
  const { id, version } = await waitingCard("rejectedit");
  await approve(version);
  await revise(version);
  await revise((await versions(id))[1].id);
  await reject((await versions(id))[2].id, "Wrong name");
  expect(await card(id)).toMatchObject({ status: "approved", live_version_id: version });
  expect(await states(id)).toEqual(["approved", "superseded", "rejected"]);
  const { cards } = await listCards(staff, { search: `rejectedit-${run}` });
  expect(cards).toMatchObject([{ recipientName: "Ana", hasPendingEdit: false }]);
});

test("rejecting a new card reopens the customer's link with the content and the note", async () => {
  const { data: id } = await staff.rpc("create_card", {
    p_order_reference: `return-${run}`,
    p_customer_contact: "",
    p_content: {},
  });
  const { data: p_token } = await staff.rpc("new_form_link", { p_card_id: id });
  const open = async () => (await anon.rpc("open_form", { p_token })).data;
  const send = async () =>
    anon.rpc("submit_form", {
      p_token,
      p_content: { ...content, consent: true },
      p_expected: (await open()).updated_at,
    });
  expect((await open()).note).toBeNull();
  await send();
  expect(await open()).toBeNull();

  await reject((await versions(id))[0].id, " Please check the name. ");
  expect((await card(id)).status).toBe("draft");
  expect(await open()).toMatchObject({ message: "Corrected", note: "Please check the name." });
  expect((await send()).error).toBeNull();
  expect(await states(id)).toEqual(["rejected", "pending"]);
});

test("two reviewers cannot both decide", async () => {
  const { id, version } = await waitingCard("race");
  const results = await Promise.all([approve(version), reject(version)]);
  expect(results.filter(({ error }) => !error)).toHaveLength(1);
  expect(await states(id)).not.toContain("pending");
});

test("print steps move only from the status shown, and never skip the review", async () => {
  const { id, version } = await waitingCard("steps");
  expect((await move(id, "pending_review", "approved")).error?.message).toBe("card_changed");
  await approve(version);
  expect((await move(id, "approved", "ready_to_print")).error).toBeNull();
  expect((await move(id, "approved", "printed")).error?.message).toBe("card_changed");
  expect((await move(id, "ready_to_print", "draft")).error?.message).toBe("card_changed");
  expect((await move(id, "ready_to_print", "approved")).error).toBeNull();
});

test("a deactivated card cannot be reviewed or moved", async () => {
  const { id, version } = await waitingCard("off");
  await service.from("cards").update({ deactivated_at: new Date().toISOString() }).eq("id", id);
  for (const { error } of [await approve(version), await reject(version), await revise(version)])
    expect(error?.message).toBe("card_changed");
});
