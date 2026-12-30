import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The signed-in staff member, or null. An Auth user without a profile row is not staff. */
export const getStaff = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("id", data.claims.sub)
    .maybeSingle();
  if (error) throw new Error("Could not check staff access", { cause: error });
  return profile as { id: string; display_name: string } | null;
});

/** Call in every staff page and server action, not only in the layout. */
export async function requireStaff() {
  return (await getStaff()) ?? redirect("/login");
}
