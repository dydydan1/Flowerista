// Slows down password guessing and form spam. Returning nothing passes the request on to the app.
export default function limitPosts() {}

export const config = {
  path: ["/login", "/form", "/edit"],
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
