import { z } from "zod";

const SOCIAL_HOSTS = ["facebook.com", "fb.com", "instagram.com"];

function isSocialPage(value: string) {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, username, password } = new URL(value);
  return (
    protocol === "https:" &&
    !username &&
    !password &&
    SOCIAL_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
  );
}

// Limits match the brand_settings table.
export const brandSettingsSchema = z.object({
  brand_name: z.string().trim().min(1, "Enter the brand name.").max(80, "Use 80 characters or fewer."),
  cta_label: z.string().trim().min(1, "Enter the button text.").max(40, "Use 40 characters or fewer."),
  cta_url: z
    .string()
    .trim()
    .max(300, "Use 300 characters or fewer.")
    .refine(
      (value) => value === "" || isSocialPage(value),
      "Enter a full Facebook or Instagram link that starts with https://",
    )
    .transform((value) => (value ? new URL(value).href : null)),
});
