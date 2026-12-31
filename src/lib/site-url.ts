import "server-only";

/** The address printed inside every QR code. It must never change after the first print. */
export function cardUrl(slug: string) {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const site = process.env.SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return new URL(`/c/${slug}`, site).href;
}
