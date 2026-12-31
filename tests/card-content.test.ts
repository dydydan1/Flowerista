import { expect, test } from "vitest";
import { EMPTY_CONTENT } from "@/lib/card-content";
import { completeSchema, contentSchema, fieldErrors, orderSchema } from "@/lib/card-schema";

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

test("rejects unknown choices, impossible dates and wrong types", () => {
  expect(parse({ occasion: "toString" }).success).toBe(false);
  expect(parse({ template_id: "toString" }).success).toBe(false);
  expect(parse({ font_id: "" }).success).toBe(false);
  expect(parse({ occasion_date: "2027-02-30" }).success).toBe(false);
  expect(parse({ message: { text: "x" } }).success).toBe(false);
  expect(parse({ occasion_date: "2027-02-14" }).success).toBe(true);
});

test("a card going to review needs a recipient, message and occasion", () => {
  const { error } = completeSchema.safeParse({ ...EMPTY_CONTENT, message: " \n ", consent: true });
  expect(Object.keys(fieldErrors(error).errors!)).toEqual(["recipient_name", "message", "occasion"]);
  const full = { ...EMPTY_CONTENT, recipient_name: "Ana", message: "Hi", occasion: "other" };
  expect(completeSchema.safeParse({ ...full, consent: true }).success).toBe(true);
  expect(completeSchema.safeParse(full).success).toBe(false);
});

test("an order reference is required", () => {
  expect(orderSchema.safeParse({ order_reference: " \n ", customer_contact: "" }).success).toBe(false);
});
