// Clients for the local Supabase stack (npm run db:start). Never a hosted project.
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(
  execSync("npx supabase status -o json", { stdio: ["ignore", "pipe", "ignore"] }).toString(),
);
const url: string = status.API_URL;
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("These tests write data, so they only run against local Supabase");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const service = createClient(url, status.SECRET_KEY, options);
export const anon = createClient(url, status.PUBLISHABLE_KEY, options);

/** Marks everything this test file creates, so cleanUp removes only that. */
export const run = randomUUID();
const userIds: string[] = [];

export async function signedIn(name: string, { staff = false } = {}) {
  const email = `${name}-${run}@example.test`;
  const password = randomUUID();
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const { id } = data.user;
  userIds.push(id);
  if (staff) {
    const profile = await service.from("profiles").insert({ id, display_name: "Test" });
    if (profile.error) throw profile.error;
  }
  const client = createClient(url, status.PUBLISHABLE_KEY, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { client, id };
}

export async function newCard(suffix: string, fields: object = {}) {
  const { data, error } = await service
    .from("cards")
    .insert({ order_reference: `${suffix}-${run}`, ...fields })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export const complete = {
  recipient_name: "Ana",
  message: "Happy birthday 🌷\nLove, Ben",
  occasion: "birthday",
  template_id: "t",
  font_id: "f",
  consent_at: new Date().toISOString(),
  submitted_at: new Date().toISOString(),
};

export async function newVersion(cardId: string, fields: object) {
  const { error } = await service
    .from("card_versions")
    .insert({ card_id: cardId, version_no: 1, ...complete, ...fields });
  if (error) throw error;
}

export async function cleanUp() {
  await service.from("cards").delete().like("order_reference", `%${run}`);
  for (const id of userIds) await service.auth.admin.deleteUser(id);
}
