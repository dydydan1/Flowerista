import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { anon, cleanUp, run, service, signedIn } from "./local-supabase";

let staff: SupabaseClient;
let staffId: string;
let outsider: SupabaseClient;

const content = {
  recipient_name: "Ana",
  sender_name: "",
  message: "Hello\n🌷",
  occasion: "birthday",
  occasion_date: "2027-02-14",
  template_id: "garden",
  font_id: "lora",
  consent: true,
};

async function create(name: string, p_content: object = {}, client = staff) {
  return client.rpc("create_card", {
    p_order_reference: `${name}-${run}`,
    p_customer_contact: "0917 000 0000",
    p_content,
  });
}

async function cardWithLink(name: string, p_content: object = {}) {
  const { data: id } = await create(name, p_content);
  const { data: token } = await staff.rpc("new_form_link", { p_card_id: id });
  return { id: id as string, token: token as string };
}

const open = async (p_token: string) => (await anon.rpc("open_form", { p_token })).data;
const save = (p_token: string, p_content: object, p_expected: string) =>
  anon.rpc("save_form", { p_token, p_content, p_expected });

beforeAll(async () => {
  ({ client: staff, id: staffId } = await signedIn("staff", { staff: true }));
  outsider = (await signedIn("outsider")).client;
});

afterAll(cleanUp);

describe("staff drafts", () => {
  test("staff can create and edit a draft", async () => {
    const { data: id, error } = await create("staff", content);
    expect(error).toBeNull();
    const read = () =>
      staff
        .from("cards")
        .select("status, created_by, card_versions!card_versions_card_id_fkey(*)")
        .eq("id", id)
        .single();
    const { data: card } = await read();
    expect(card).toMatchObject({ status: "draft", created_by: staffId });
    const version = card!.card_versions[0];
    expect(version).toMatchObject({ recipient_name: "Ana", sender_name: null, version_no: 1 });

    const edit = (order: string, p_expected: string) =>
      staff.rpc("save_card_draft", {
        p_card_id: id,
        p_order_reference: `${order}-${run}`,
        p_customer_contact: "",
        p_content: { ...content, recipient_name: "Bea" },
        p_expected,
      });
    expect((await edit("renamed", version.updated_at)).error).toBeNull();
    // The first editor's copy is now old, so nothing from it may be saved.
    expect((await edit("overwrite", version.updated_at)).error?.message).toBe("stale_draft");
    const { data: names } = await staff.from("cards").select("order_reference").eq("id", id);
    expect(names).toEqual([{ order_reference: `renamed-${run}` }]);
  });

  test("nobody else can create cards or links", async () => {
    const { data: id } = await create("guarded");
    for (const client of [anon, outsider]) {
      expect((await create("intruder", {}, client)).error?.code).toBe("42501");
      expect((await client.rpc("new_form_link", { p_card_id: id })).error?.code).toBe("42501");
      const edit = await client.rpc("save_card_draft", {
        p_card_id: id,
        p_order_reference: "x",
        p_customer_contact: "",
        p_content: {},
        p_expected: new Date().toISOString(),
      });
      expect(edit.error?.code).toBe("42501");
    }
  });

  test("an order can have only one card", async () => {
    await create("twice");
    expect((await create("TWICE")).error?.code).toBe("23505");
  });

  test("a message needs consent, and a refused card leaves nothing behind", async () => {
    const { error } = await create("noconsent", { ...content, consent: false });
    expect(error?.message).toBe("consent_required");
    const { data } = await service
      .from("cards")
      .select("id")
      .eq("order_reference", `noconsent-${run}`);
    expect(data).toEqual([]);
  });
});

describe("customer form link", () => {
  test("opens and saves only its own draft, without contact details", async () => {
    const { id, token } = await cardWithLink("link");
    expect(token).toMatch(/^[\w-]{43}$/);
    const form = await open(token);
    expect(form).toMatchObject({ order_reference: `link-${run}`, message: null });
    expect(JSON.stringify(form)).not.toContain("0917");
    expect(form.suggestions).toHaveLength(18);

    const saved = await save(token, content, form.updated_at);
    expect(saved.error).toBeNull();
    expect(await open(token)).toMatchObject({
      message: "Hello\n🌷",
      occasion_date: "2027-02-14",
      template_id: "garden",
      updated_at: saved.data,
    });
    expect((await save(token, content, form.updated_at)).error?.message).toBe("stale_draft");

    const { data: card } = await service
      .from("cards")
      .select("form_token_hash, updated_at, created_at")
      .eq("id", id)
      .single();
    expect(card!.form_token_hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(card!.updated_at > card!.created_at).toBe(true);
  });

  test("a customer cannot save a message without consent", async () => {
    const { token } = await cardWithLink("consent");
    const { updated_at } = await open(token);
    const { error } = await save(token, { ...content, consent: false }, updated_at);
    expect(error?.message).toBe("consent_required");
  });

  test("a new link replaces the old one", async () => {
    const { id, token } = await cardWithLink("replace");
    const { data: next } = await staff.rpc("new_form_link", { p_card_id: id });
    expect(await open(token)).toBeNull();
    expect(await open(next)).not.toBeNull();
  });

  test.each([{ status: "pending_review" }, { deactivated_at: new Date().toISOString() }])(
    "stops working once the card is %o",
    async (change) => {
      const { id, token } = await cardWithLink(`closed-${Object.keys(change)[0]}`);
      const { updated_at } = await open(token);
      await service.from("cards").update(change).eq("id", id);
      expect(await open(token)).toBeNull();
      expect((await save(token, content, updated_at)).error?.message).toBe("not_editable");
      const link = await staff.rpc("new_form_link", { p_card_id: id });
      expect(link.error?.message).toBe("not_editable");
    },
  );

  test("guessed, empty and hashed tokens open nothing", async () => {
    const { token } = await cardWithLink("guess");
    const hash = createHash("sha256").update(token).digest("hex");
    for (const wrong of ["", "x".repeat(43), hash]) expect(await open(wrong)).toBeNull();
  });
});

describe("sending to review", () => {
  const versions = async (id: string) =>
    (await service.from("card_versions").select("*").eq("card_id", id)).data!;
  const status = async (id: string) =>
    (await service.from("cards").select("status").eq("id", id).single()).data!.status;

  test("a customer's confirmed card goes to review and closes the link", async () => {
    const { id, token } = await cardWithLink("send");
    const { updated_at } = await open(token);
    const send = (p_expected: string) =>
      anon.rpc("submit_form", { p_token: token, p_content: content, p_expected });

    expect((await send(updated_at)).error).toBeNull();
    expect(await status(id)).toBe("pending_review");
    expect(await versions(id)).toMatchObject([
      { review_state: "pending", message: "Hello\n🌷", submitted_by: null },
    ]);
    expect(await open(token)).toBeNull();
    expect((await send(updated_at)).error?.message).toBe("not_editable");
  });

  test("an unfinished card is refused and nothing changes", async () => {
    const { id, token } = await cardWithLink("unfinished");
    const { updated_at } = await open(token);
    for (const missing of ["recipient_name", "message", "occasion", "template_id", "font_id"]) {
      const { error } = await anon.rpc("submit_form", {
        p_token: token,
        p_content: { ...content, [missing]: "" },
        p_expected: updated_at,
      });
      expect(error?.code, missing).toBe("23514");
    }
    expect(await status(id)).toBe("draft");
    expect((await open(token)).recipient_name).toBeNull();
  });

  test("staff can submit for a customer, and only staff", async () => {
    const { data: id } = await create("bystaff", content);
    const [{ updated_at }] = await versions(id);
    const submit = (client: SupabaseClient) =>
      client.rpc("submit_card", {
        p_card_id: id,
        p_order_reference: `bystaff-${run}`,
        p_customer_contact: "",
        p_content: content,
        p_expected: updated_at,
      });
    expect((await submit(anon)).error?.code).toBe("42501");
    expect((await submit(outsider)).error?.code).toBe("42501");
    expect((await submit(staff)).error).toBeNull();
    expect(await versions(id)).toMatchObject([{ review_state: "pending", submitted_by: staffId }]);
  });

  test("a card someone else changed cannot be submitted from an old copy", async () => {
    const { token } = await cardWithLink("oldcopy");
    const { updated_at } = await open(token);
    await save(token, content, updated_at);
    const { error } = await anon.rpc("submit_form", {
      p_token: token,
      p_content: content,
      p_expected: updated_at,
    });
    expect(error?.message).toBe("stale_draft");
  });
});
