import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type DeliverySettings = { delivery_fee: number; free_delivery_threshold: number | null };
export const DEFAULT_DELIVERY: DeliverySettings = { delivery_fee: 250, free_delivery_threshold: 5000 };

export const deliverySettingsQuery = queryOptions({
  queryKey: ["store-settings", "delivery"],
  queryFn: async (): Promise<DeliverySettings> => {
    const { data, error } = await supabase.from("store_settings").select("delivery_fee, free_delivery_threshold").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data ?? DEFAULT_DELIVERY;
  },
});

export function deliveryFeeFor(subtotal: number, s: DeliverySettings) {
  return s.free_delivery_threshold != null && subtotal >= s.free_delivery_threshold ? 0 : s.delivery_fee;
}
