import "server-only";
import { z } from "zod";
import { cardUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

/** What a QR print needs, or null unless the card is approved and active. */
export async function getPrintableCard(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select("order_reference, public_slug")
    .eq("id", id)
    .is("deactivated_at", null)
    .not("live_version_id", "is", null)
    .maybeSingle();
  if (error) throw new Error("Could not load the card", { cause: error });
  return data && { orderReference: data.order_reference as string, url: cardUrl(data.public_slug) };
}
