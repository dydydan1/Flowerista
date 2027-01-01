import "server-only";

/** The address printed inside every QR code. It must never change after the first print. */
export function cardUrl(slug: string) {
  return new URL(`/c/${slug}`, process.env.SITE_URL || "http://localhost:3000").href;
}
