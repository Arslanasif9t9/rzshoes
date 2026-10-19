import { describe, expect, it } from "vitest";
import { standing, rewardText, type Tier } from "@/lib/rewards";
import { problemText } from "@/lib/quote";

const tier = (name: string, min: number): Tier => ({ id: name, name, min_orders: min, reward_kind: "percent", reward_value: min, color: "#000000", is_active: true, created_at: "" });
const tiers = [tier("Gold", 6), tier("Silver", 3), tier("VIP", 10)];

describe("standing", () => {
  it("has no badge before the first tier and points at Silver", () => {
    const s = standing(tiers, 1);
    expect(s.current).toBeNull();
    expect(s.next?.name).toBe("Silver");
    expect(s.remaining).toBe(2);
  });
  it("picks the highest tier reached and the next one", () => {
    const s = standing(tiers, 7);
    expect(s.current?.name).toBe("Gold");
    expect(s.next?.name).toBe("VIP");
    expect(s.remaining).toBe(3);
    expect(s.progress).toBe(25);
  });
  it("is complete at the top tier", () => {
    const s = standing(tiers, 12);
    expect(s.current?.name).toBe("VIP");
    expect(s.next).toBeNull();
    expect(s.progress).toBe(100);
  });
});

describe("texts", () => {
  it("describes rewards", () => {
    expect(rewardText({ reward_kind: "percent", reward_value: 5 })).toBe("5% off every order");
    expect(rewardText({ reward_kind: "free_delivery", reward_value: 0 })).toBe("Free delivery on every order");
  });
  it("describes stock problems", () => {
    expect(problemText({ sku: "a", name: "Heel", available: 0, reason: "stock" })).toBe("Heel is sold out");
    expect(problemText({ sku: "a", name: "Heel", available: 2, reason: "stock" })).toBe("Only 2 left of Heel");
    expect(problemText({ sku: "a", name: "Heel", available: 0, reason: "missing" })).toBe("Heel is no longer available");
  });
});
