import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Tier = Tables<"loyalty_tiers">;
export type MarketingSettings = Tables<"marketing_settings">;
export type RewardCoupon = Tables<"coupons">;

export const DEFAULT_MARKETING: MarketingSettings = {
  id: 1, loyalty_enabled: true, welcome_enabled: false, welcome_amount: 200, welcome_min_order: 1000,
  referral_enabled: false, referral_friend_amount: 200, referral_reward_amount: 200, updated_at: "",
};

export const marketingQuery = queryOptions({
  queryKey: ["marketing-settings"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data } = await supabase.from("marketing_settings").select("*").eq("id", 1).maybeSingle();
    return data ?? DEFAULT_MARKETING;
  },
});

export const tiersQuery = queryOptions({
  queryKey: ["loyalty-tiers"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("loyalty_tiers").select("*").eq("is_active", true).order("min_orders", { ascending: true });
    if (error) return [] as Tier[];
    return data;
  },
});

export const myReferralQuery = queryOptions({
  queryKey: ["customer", "referral"],
  queryFn: async () => {
    const { data: code } = await supabase.rpc("my_referral_code");
    const { data: rows } = await supabase.from("referrals").select("status");
    const list = rows ?? [];
    return { code: code ?? "", friends: list.length, rewarded: list.filter((r) => r.status === "rewarded").length };
  },
});

export const myCouponsQuery = queryOptions({
  queryKey: ["customer", "coupons"],
  queryFn: async () => {
    const { data, error } = await supabase.from("coupons").select("*").order("created_at", { ascending: false });
    if (error) return [] as RewardCoupon[];
    return data;
  },
});

/** Where a customer stands: current badge, next badge and how far away it is. Counts delivered orders only. */
export function standing(tiers: Tier[], delivered: number) {
  const sorted = [...tiers].sort((a, b) => a.min_orders - b.min_orders);
  const current = [...sorted].reverse().find((t) => t.min_orders <= delivered) ?? null;
  const next = sorted.find((t) => t.min_orders > delivered) ?? null;
  const from = current?.min_orders ?? 0;
  const progress = next ? Math.round(((delivered - from) / (next.min_orders - from)) * 100) : 100;
  return { current, next, progress, remaining: next ? next.min_orders - delivered : 0 };
}

export const rewardText = (t: Pick<Tier, "reward_kind" | "reward_value">) =>
  t.reward_kind === "percent" ? `${t.reward_value}% off every order` : t.reward_kind === "free_delivery" ? "Free delivery on every order" : "Badge only";
