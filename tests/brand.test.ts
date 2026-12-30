import { expect, test } from "vitest";
import { brandSettingsSchema } from "@/lib/brand";

const parse = (cta_url: string) =>
  brandSettingsSchema.safeParse({ brand_name: " Flowerista ", cta_label: "Order", cta_url });

test("accepts Facebook and Instagram pages, or no link", () => {
  expect(parse("https://www.facebook.com/flowerista").data?.cta_url).toBe(
    "https://www.facebook.com/flowerista",
  );
  expect(parse("https://instagram.com/flowerista").success).toBe(true);
  expect(parse("").data).toMatchObject({ brand_name: "Flowerista", cta_url: null });
});

test.each([
  "javascript:alert(1)",
  "http://facebook.com/x",
  "https://evilfacebook.com/x",
  "https://facebook.com.evil.test/x",
  "https://facebook.com@evil.test/x",
  "facebook.com/x",
])("rejects %s", (url) => {
  expect(parse(url).success).toBe(false);
});
