"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { brandSettingsSchema } from "@/lib/brand";
import { createClient } from "@/lib/supabase/server";

export type BrandValues = { brand_name: string; cta_label: string; cta_url: string };
export type SettingsState = {
  values: BrandValues;
  errors?: Partial<Record<keyof BrandValues, string[]>>;
  message?: string;
  saved?: boolean;
};

export async function saveSettings(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const staff = await requireStaff();
  const text = (name: keyof BrandValues) => String(formData.get(name) ?? "").slice(0, 1000);
  const values = {
    brand_name: text("brand_name"),
    cta_label: text("cta_label"),
    cta_url: text("cta_url"),
  };

  const parsed = brandSettingsSchema.safeParse(values);
  if (!parsed.success) return { values, errors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brand_settings")
    .update({ ...parsed.data, updated_by: staff.id })
    .eq("id", true)
    .select("brand_name, cta_label, cta_url")
    .single();
  if (error) {
    console.error("Saving brand settings failed", error.code);
    return { values, message: "Could not save. Please try again." };
  }

  revalidatePath("/dashboard", "layout");
  return {
    values: { ...data, cta_url: data.cta_url ?? "" },
    message: "Settings saved.",
    saved: true,
  };
}
