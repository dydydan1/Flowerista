import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brand_settings")
    .select("brand_name, cta_label, cta_url")
    .single();
  if (error) throw new Error("Could not load brand settings", { cause: error });

  return (
    <>
      <h1 className="text-2xl font-semibold">Brand settings</h1>
      <p className="mt-2 text-stone-600">These appear at the bottom of every message card.</p>
      <SettingsForm initial={{ ...data, cta_url: data.cta_url ?? "" }} />
    </>
  );
}
