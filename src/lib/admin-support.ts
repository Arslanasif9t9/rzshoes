import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type AdminChat = Omit<Tables<"support_chats">, "token">;
const COLS = "id, user_id, customer_name, blocked, phone, phone_digits, topic, product_sku, product_name, order_number, status, unread_admin, unread_customer, admin_read_at, customer_read_at, last_sender, last_message_at, created_at";

export const adminChatsQuery = queryOptions({
  queryKey: ["admin", "chats"],
  queryFn: async () => {
    const { data, error } = await supabase.from("support_chats").select(COLS).order("last_message_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data as AdminChat[];
  },
  refetchInterval: 6000,
});

/** Number of chats waiting for an admin reply (used by the menu badge). */
export const unreadChatsQuery = queryOptions({
  queryKey: ["admin", "chats-unread"],
  queryFn: async () => {
    const { count, error } = await supabase.from("support_chats").select("id", { count: "exact", head: true }).gt("unread_admin", 0);
    if (error) throw error;
    return count ?? 0;
  },
  refetchInterval: 10_000,
});

export const chatMessagesQuery = (chatId: string) =>
  queryOptions({
    queryKey: ["admin", "chat-messages", chatId],
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages").select("*").eq("chat_id", chatId).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      return data;
    },
    refetchInterval: 4000,
  });

/** A short two-tone beep (no audio file needed). Browsers may block it until the admin has clicked once on the page. */
export function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.start(t); o.stop(t + 0.16);
    });
    setTimeout(() => void ctx.close(), 600);
  } catch { /* ignore */ }
}
