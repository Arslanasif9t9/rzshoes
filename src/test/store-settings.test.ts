import { describe, expect, it } from "vitest";
import { deliveryFeeFor, formatPhone, toDigits, waUrl } from "@/lib/store-settings";

describe("deliveryFeeFor", () => {
  const rule = { delivery_fee: 250, free_delivery_threshold: 5000 };
  it("charges below the threshold and is free at or above it", () => {
    expect(deliveryFeeFor(4999, rule)).toBe(250);
    expect(deliveryFeeFor(5000, rule)).toBe(0);
  });
  it("always charges when free delivery is switched off", () => {
    expect(deliveryFeeFor(99999, { delivery_fee: 400, free_delivery_threshold: null })).toBe(400);
  });
});

describe("phone helpers", () => {
  it("normalises Pakistani numbers to international digits", () => {
    expect(toDigits("0300 1234567")).toBe("923001234567");
    expect(toDigits("+92 300 1234567")).toBe("923001234567");
    expect(toDigits("923001234567")).toBe("923001234567");
    expect(toDigits("3001234567")).toBe("923001234567");
  });
  it("formats and builds links", () => {
    expect(formatPhone("923700180095")).toBe("+92-370-0180095");
    expect(waUrl("923700180095")).toBe("https://wa.me/923700180095");
    expect(waUrl("92300", "hi there")).toBe("https://wa.me/92300?text=hi%20there");
  });
});
