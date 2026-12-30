"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

export type LoginState = { error: string; email: string } | null;

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().slice(0, 254);
  const wrong = { error: "Wrong email or password.", email };

  const parsed = credentials.safeParse({ email, password: formData.get("password") });
  if (!parsed.success) return wrong;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return error.code === "invalid_credentials"
      ? wrong
      : { error: "Could not sign in right now. Please try again in a few minutes.", email };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile) {
    await supabase.auth.signOut({ scope: "local" });
    return profileError
      ? { error: "Could not sign in right now. Please try again in a few minutes.", email }
      : wrong;
  }
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
