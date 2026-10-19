import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { OrderWithItems } from "@/lib/admin-orders";
import { takePendingClaim } from "@/lib/last-order";

export type Profile = Pick<Tables<"profiles">, "full_name" | "phone" | "city" | "address">;
export const EMPTY_PROFILE: Profile = { full_name: "", phone: "", city: "", address: "" };

/** The signed-in customer (if any) and their saved details. Display only: the database enforces access with RLS. */
export const customerQuery = queryOptions({
  queryKey: ["customer"],
  queryFn: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user ?? null;
    if (!user) return { userId: null as string | null, email: null as string | null, profile: null as Profile | null };
    const { data } = await supabase.from("profiles").select("full_name, phone, city, address").eq("user_id", user.id).maybeSingle();
    return { userId: user.id as string | null, email: (user.email ?? null) as string | null, profile: (data ?? { ...EMPTY_PROFILE, full_name: String(user.user_metadata?.["full_name"] ?? "") }) as Profile | null };
  },
});

export function saveProfile(userId: string, profile: Profile) {
  return supabase.from("profiles").upsert({ user_id: userId, ...profile }, { onConflict: "user_id" });
}

export const customerOrdersQuery = (userId: string) =>
  queryOptions({
    queryKey: ["customer", "orders", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*, order_items(*), order_status_history(*), order_messages(*)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as OrderWithItems[];
    },
  });

/** Links the order a guest placed just before creating an account (needs the order number and phone, like tracking). */
export async function claimPendingOrder(): Promise<boolean> {
  const pending = takePendingClaim();
  if (!pending) return false;
  const { data } = await supabase.rpc("claim_order", { _number: pending.number, _phone: pending.phone });
  return data === true;
}

/** "Add an older order": the same proof as tracking (order number + phone). */
export async function claimOrder(number: string, phone: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("claim_order", { _number: number.trim(), _phone: phone.trim() });
  return !error && data === true;
}
