"use server";

import { createClient } from "@/lib/supabase/server";

/** A lost count must never disturb the recipient, so errors stop here. */
export async function countScan(slug: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("count_scan", { p_slug: slug });
  if (error) console.error("Could not count a scan", error.code);
}
