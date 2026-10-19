import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Order = Tables<"orders">;
export type OrderItem = Tables<"order_items">;
export type OrderStatus = Order["status"];

export const ORDER_STATUSES: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
export const STATUS_LABEL: Record<OrderStatus, string> = { pending: "Pending", confirmed: "Confirmed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
export const STATUS_CLASS: Record<OrderStatus, string> = {
  pending: "border-primary text-primary",
  confirmed: "border-sky-500 text-sky-400",
  shipped: "border-violet-500 text-violet-400",
  delivered: "border-emerald-500 text-emerald-400",
  cancelled: "border-destructive text-destructive",
};

export const rs = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;
export const orderDate = (iso: string) => new Date(iso).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" });

export const adminOrdersQuery = queryOptions({
  queryKey: ["admin", "orders"],
  queryFn: async () => {
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return data as Order[];
  },
});

export type StatusHistory = Tables<"order_status_history">;
export type OrderMessage = Tables<"order_messages">;
export type OrderWithItems = Order & { order_items: OrderItem[]; order_status_history: StatusHistory[]; order_messages: OrderMessage[] };
export const adminOrderQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "order", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("orders").select("*, order_items(*), order_status_history(*), order_messages(*)").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as OrderWithItems | null;
    },
  });

export const pendingOrdersCountQuery = queryOptions({
  queryKey: ["admin", "orders-pending-count"],
  queryFn: async () => {
    const { count, error } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending");
    if (error) throw error;
    return count ?? 0;
  },
  refetchInterval: 60_000,
});
