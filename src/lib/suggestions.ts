import type { SupabaseClient } from "@supabase/supabase-js";
import type { Suggestion } from "@/lib/card-content";

/** For staff. The customer form gets the same list from open_form. */
export async function listSuggestions(supabase: SupabaseClient): Promise<Suggestion[]> {
  const { data, error } = await supabase
    .from("message_suggestions")
    .select("occasion, body")
    .order("occasion")
    .order("sort_order");
  if (error) throw new Error("Could not load message suggestions", { cause: error });
  return data;
}
