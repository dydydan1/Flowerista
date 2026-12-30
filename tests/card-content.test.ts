import { expect, test } from "vitest";
import { contentSchema, EMPTY_CONTENT, orderSchema } from "@/lib/card-content";

const parse = (change: object) =>
  contentSchema.safeParse({ ...EMPTY_CONTENT, consent: true, ...change });

test("keeps line breaks and emoji, and removes other control characters", () => {
  const { data } = parse({ message: "  Hi 👨‍👩‍👧\r\n\r\nLove,\tBen\u0000\u0007 ", recipient_name: "Ana\nB" });
  expect(data).toMatchObject({ message: "Hi 👨‍👩‍👧\n\nLove, Ben", recipient_name: "Ana B" });
});

test("allows 500 characters and counts one emoji as one", () => {
  expect(parse({ message: "🌷".repeat(500) }).success).toBe(true);
  expect(parse({ message: "🌷".repeat(501) }).success).toBe(false);
});

test("an empty draft needs no consent, but any name or message does", () => {
  expect(parse({ consent: false, occasion: "birthday" }).success).toBe(true);
  expect(parse({ consent: false, sender_name: "Ben" }).error?.issues[0].path).toEqual(["consent"]);
});

test("rejects unknown occasions and impossible dates", () => {
  expect(parse({ occasion: "toString" }).success).toBe(false);
  expect(parse({ occasion_date: "2027-02-30" }).success).toBe(false);
  expect(parse({ occasion_date: "2027-02-14" }).success).toBe(true);
});

test("an order reference is required", () => {
  expect(orderSchema.safeParse({ order_reference: " \n ", customer_contact: "" }).success).toBe(false);
});
