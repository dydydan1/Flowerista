import type { CookieOptionsWithName } from "@supabase/ssr";

/** Only the server uses the session, so scripts in the page must not be able to read it. */
export const cookieOptions: CookieOptionsWithName = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  // The database ends a session after 7 days, see private.is_staff().
  maxAge: 7 * 24 * 60 * 60,
};
