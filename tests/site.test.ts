// Runs the production build against local Supabase: npm run test:site
import { spawn, type ChildProcess } from "node:child_process";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { anon, cleanUp, publishableKey, run, service, signedIn, url } from "./local-supabase";

vi.setConfig({ testTimeout: 40_000, hookTimeout: 60_000 });

const PORT = 3199;
const site = `http://localhost:${PORT}`;
let server: ChildProcess;
let staff: SupabaseClient;
let staffLogin: { email: string; password: string };
let staffCookies: string;
let outsiderCookies: string;

/** The same cookies a browser holds after signing in. */
async function cookiesOf(client: SupabaseClient) {
  const jar = new Map<string, string>();
  const browser = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => jar.set(name, value)),
    },
  });
  const { data } = await client.auth.getSession();
  await browser.auth.setSession(data.session!);
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

const get = (path: string, cookie = "") =>
  fetch(site + path, { redirect: "manual", headers: { cookie } });

beforeAll(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", `${PORT}`], {
    env: { ...process.env, NODE_ENV: "production", SITE_URL: "https://cards.example.com" },
    stdio: "ignore",
  });
  ({ client: staff, ...staffLogin } = await signedIn("staff", { staff: true }));
  staffCookies = await cookiesOf(staff);
  outsiderCookies = await cookiesOf((await signedIn("outsider")).client);
  await vi.waitFor(() => fetch(site + "/form"), { timeout: 40_000, interval: 300 });
});

afterAll(async () => {
  server.kill();
  await cleanUp();
});

const content = {
  recipient_name: "Ana",
  message: "Hello <img src=x onerror=alert(1)>",
  occasion: "birthday",
  template_id: "garden",
  font_id: "lora",
  consent: true,
};

async function must<T>(call: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await call;
  if (error) throw new Error(error.message);
  return data;
}

const pendingId = async (card_id: string) =>
  (await service.from("card_versions").select("id").match({ card_id, review_state: "pending" }).single())
    .data!.id;

test("one order from draft to delivered, with an edit, a reprint and deactivation", async () => {
  const id: string = await must(
    staff.rpc("create_card", {
      p_order_reference: `site-${run}`,
      p_customer_contact: "0917 000 0000",
      p_content: {},
    }),
  );
  const { public_slug } = (await service.from("cards").select().eq("id", id).single()).data!;
  const card = `/c/${public_slug}`;
  const staffPage = `/dashboard/cards/${id}`;
  const text = async (path: string, cookie = "") => (await get(path, cookie)).text();
  const qr = async () => (await text(`${staffPage}/print`, staffCookies)).match(/ d="(M\d+ 0h1v1h-1z[^"]+)"/)![1];

  // The customer fills in the form.
  const formToken: string = await must(staff.rpc("new_form_link", { p_card_id: id }));
  const form = await must(anon.rpc("open_form", { p_token: formToken }));
  await must(
    anon.rpc("submit_form", { p_token: formToken, p_content: content, p_expected: form.updated_at }),
  );
  expect((await get(card)).status).toBe(404);
  expect((await get(`${staffPage}/print`, staffCookies)).status).toBe(404);
  expect((await get(`${staffPage}/qr`, staffCookies)).status).toBe(404);

  // Staff approve it, so it goes live and can be printed.
  await must(staff.rpc("approve_version", { p_version_id: await pendingId(id) }));
  const page = await get(card);
  expect(page.status).toBe(200);
  expect(page.headers.get("cache-control")).toContain("no-store");
  const html = await page.text();
  expect(html).toContain("Hello &lt;img");
  expect(html).not.toContain("<img src=x");
  expect(html).toContain('name="robots" content="noindex, nofollow"');
  for (const secret of ["0917", id, `site-${run}`]) expect(html).not.toContain(secret);

  const firstQr = await qr();
  const png = await get(`${staffPage}/qr`, staffCookies);
  expect(png.headers.get("content-type")).toBe("image/png");
  expect(png.headers.get("content-disposition")).toContain("attachment");
  const move = (p_from: string, p_to: string) =>
    must(staff.rpc("move_card", { p_card_id: id, p_from, p_to }));
  await move("approved", "ready_to_print");
  await move("ready_to_print", "printed");

  // The customer edits a printed card. The old text stays until staff approve the new one.
  const editToken: string = await must(staff.rpc("new_edit_link", { p_card_id: id }));
  const edit = await must(anon.rpc("open_edit", { p_token: editToken }));
  await must(
    anon.rpc("submit_edit", {
      p_token: editToken,
      p_content: { ...content, message: "Edited" },
      p_expected: edit.updated_at,
    }),
  );
  expect(await text(card)).not.toContain("Edited");
  await must(staff.rpc("approve_version", { p_version_id: await pendingId(id) }));
  expect(await text(card)).toContain("Edited");
  expect(await qr()).toBe(firstQr);
  await move("printed", "completed");

  // Deactivating hides the text everywhere the public can look.
  await must(staff.rpc("set_card_active", { p_card_id: id, p_active: false }));
  const off = await get(card);
  expect(off.status).toBe(404);
  const offHtml = await off.text();
  expect(offHtml).toContain("Card unavailable");
  expect(offHtml).not.toMatch(/Edited|Hello|Ana/);
  expect((await get(`${staffPage}/print`, staffCookies)).status).toBe(404);
  await must(staff.rpc("set_card_active", { p_card_id: id, p_active: true }));
  expect(await text(card)).toContain("Edited");
  expect(await qr()).toBe(firstQr);

  // Every staff page for this card is closed to visitors and to accounts that are not staff.
  for (const path of [
    "/dashboard",
    "/dashboard/settings",
    "/dashboard/cards/new",
    staffPage,
    `${staffPage}/print`,
    `${staffPage}/qr`,
  ]) {
    expect((await get(path, staffCookies)).status, path).toBe(200);
    for (const cookie of ["", outsiderCookies]) {
      const refused = await get(path, cookie);
      expect([307, 401], path).toContain(refused.status);
      if (refused.status === 307)
        expect(new URL(refused.headers.get("location")!, site).pathname).toBe("/login");
      expect(await refused.text(), path).not.toContain(`site-${run}`);
    }
  }
});

test("a wrong card link looks the same as a deactivated one, and private forms are not indexed", async () => {
  const wrong = await get(`/c/${"x".repeat(22)}`);
  expect(wrong.status).toBe(404);
  expect(await wrong.text()).toContain("Card unavailable");
  for (const path of ["/form", "/edit"])
    expect(await (await get(path)).text()).toContain('name="robots" content="noindex, nofollow"');
});

/** Submits the sign-in form the way a browser without JavaScript does. */
async function signIn(email: string, password: string) {
  const form = new FormData();
  for (const [input] of (await (await get("/login")).text()).matchAll(/<input[^>]+type="hidden"[^>]*>/g)) {
    const read = (name: string) =>
      (input.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
    form.append(read("name"), read("value"));
  }
  form.set("email", email);
  form.set("password", password);
  const response = await fetch(`${site}/login`, { method: "POST", body: form, redirect: "manual" });
  const kept = response.headers.getSetCookie().filter((cookie) => !/=;|Max-Age=0/i.test(cookie));
  return { response, kept };
}

test("signing in gives a cookie that scripts cannot read, and signing out ends it", async () => {
  const { response, kept } = await signIn(staffLogin.email, staffLogin.password);
  expect(response.headers.get("location")).toContain("/dashboard");
  expect(kept.length).toBeGreaterThan(0);
  for (const cookie of kept) {
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; Secure/i);
    expect(cookie).toMatch(/; SameSite=lax/i);
  }

  const { client, email, password } = await signedIn("leaver", { staff: true });
  const cookies = await cookiesOf(client);
  expect((await get("/dashboard", cookies)).status).toBe(200);
  await client.auth.signOut({ scope: "local" });
  const after = await get("/dashboard", cookies);
  expect(after.status).toBe(307);
  expect(await after.text()).not.toContain(`site-${run}`);

  // Wrong passwords and accounts that are not staff get the same answer and no session.
  const outsider = await signedIn("not-staff");
  for (const [name, secret] of [
    [email, `${password}x`],
    [outsider.email, outsider.password],
  ]) {
    const refused = await signIn(name, secret);
    expect(refused.kept).toEqual([]);
    expect(await refused.response.text()).toContain("Wrong email or password.");
  }
});

test("other sites cannot frame any page", async () => {
  for (const path of ["/login", "/form", "/edit", `/c/${"x".repeat(22)}`]) {
    const { headers } = await get(path);
    expect(headers.get("content-security-policy"), path).toContain("frame-ancestors 'none'");
    expect(headers.get("x-content-type-options"), path).toBe("nosniff");
    expect(headers.get("x-powered-by"), path).toBeNull();
  }
});
