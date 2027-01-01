// Supabase pauses a free project that gets few database requests in a week, and then no QR
// code opens. This asks for a card that does not exist, six times a day.
export default async function keepAwake() {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/open_card`, {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      "content-type": "application/json",
    },
    body: JSON.stringify({ p_slug: "keep-awake" }),
  });
  if (!response.ok) throw new Error(`Supabase answered ${response.status}`);
}

export const config = { schedule: "0 */4 * * *" };
