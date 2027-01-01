import { afterEach, expect, test, vi } from "vitest";
import keepAwake from "../netlify/functions/keep-awake.mjs";
import { publishableKey, url } from "./local-supabase";

afterEach(() => vi.unstubAllEnvs());

test("the scheduled request reaches the database, and a refusal is reported", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", publishableKey);
  await keepAwake();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `${url}/nowhere`);
  await expect(keepAwake()).rejects.toThrow("Supabase answered");
});
