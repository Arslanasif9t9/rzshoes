import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CartItem } from "@/lib/cart";

/** What the database says an order would cost (prices, stock, delivery and the single best discount). */
export type Quote = {
  subtotal: number;
  discount: number;
  delivery_fee: number;
  total: number;
  discount_label: string;
  applied: "" | "coupon" | "referral" | "welcome" | "tier";
  applied_code: string;
  coupon_ok: boolean;
  coupon_message: string;
  problems: { sku: string; name: string; available: number; reason: "missing" | "stock" }[];
};

// ---- the coupon / friend code the customer typed (kept in this browser until the order is placed) ----
const KEY = "rz-coupon-v1";
let code = "";
let loaded = false;
const listeners = new Set<() => void>();
function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { code = (localStorage.getItem(KEY) ?? "").slice(0, 30); } catch { /* ignore */ }
}
export function setCouponCode(next: string) {
  load();
  code = next.trim().slice(0, 30);
  try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useCouponCode = () => useSyncExternalStore(subscribe, () => { load(); return code; }, () => "");

/** Asks the database for the order total. `phone` makes first-order offers and per-customer limits accurate. */
export function useQuote(items: CartItem[], phone?: string) {
  const coupon = useCouponCode();
  const digits = (phone ?? "").replace(/\D/g, "");
  const usablePhone = digits.length >= 10 ? digits : "";
  const payload = items.map((i) => ({ sku: i.sku, size: i.size, quantity: i.quantity }));
  return useQuery({
    queryKey: ["quote", JSON.stringify(payload), coupon, usablePhone],
    enabled: payload.length > 0,
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("quote_order", { _items: payload, _coupon: coupon || null, _phone: usablePhone || null });
      if (error) throw error;
      return data as unknown as Quote;
    },
  });
}

export const problemText = (p: Quote["problems"][number]) =>
  p.reason === "missing" ? `${p.name} is no longer available` : p.available === 0 ? `${p.name} is sold out` : `Only ${p.available} left of ${p.name}`;
