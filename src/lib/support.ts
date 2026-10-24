import { useSyncExternalStore } from "react";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { requestAiReply } from "@/lib/ai.functions";

/** Support chat helpers. Guests are identified by a secret token kept in this browser; signed-in customers can also be matched by user id. */
export type ChatContext = { topic?: string; productSku?: string; productName?: string; orderNumber?: string };
export type ChatMessage = { id: string; sender: "customer" | "admin" | "ai"; body: string; image_path: string; created_at: string };
export type ChatData = {
  id: string;
  status: "open" | "closed";
  blocked: boolean;
  ai_typing: boolean;
  needs_human: boolean;
  unread: number;
  admin_read_at: string | null;
  topic: string;
  product_name: string;
  order_number: string;
  customer_name: string;
  messages: ChatMessage[];
};
type Stored = { id: string; token: string | null };

const KEY = "rz-chat-v1";
const WHO_KEY = "rz-chat-who-v1";

function readStored(): Stored | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (x && typeof x.id === "string") return { id: x.id, token: typeof x.token === "string" ? x.token : null };
  } catch { /* ignore */ }
  return null;
}
export function readWho(): { name: string; phone: string } | null {
  try {
    const x = JSON.parse(localStorage.getItem(WHO_KEY) ?? "null");
    if (x && typeof x.name === "string" && typeof x.phone === "string") return x;
  } catch { /* ignore */ }
  return null;
}

/** Window state shared by the whole storefront (button, product page, order pages, account). */
type Ui = { open: boolean; context: ChatContext | null; stored: Stored | null; ready: boolean };
let ui: Ui = { open: false, context: null, stored: null, ready: false };
const listeners = new Set<() => void>();
const set = (next: Partial<Ui>) => { ui = { ...ui, ...next }; listeners.forEach((l) => l()); };
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useChatUi = () => useSyncExternalStore(subscribe, () => ui, () => ui);

/** Call once in the browser so the saved chat is picked up after hydration. */
export function initChat() {
  if (!ui.ready) set({ stored: readStored(), ready: true });
}
export function openChat(context?: ChatContext, chatId?: string) {
  if (chatId) {
    const keep = ui.stored?.id === chatId ? ui.stored : { id: chatId, token: null };
    try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignore */ }
    set({ open: true, context: null, stored: keep });
    return;
  }
  set({ open: true, context: context ?? null });
}
export function adoptChat(chatId: string) {
  if (ui.stored) return;
  const keep = { id: chatId, token: null };
  try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignore */ }
  set({ stored: keep });
}
export function closeChat() { set({ open: false }); }
export function forgetChat() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  set({ stored: null });
}

export const chatQuery = (s: Stored | null, mark: boolean) =>
  queryOptions({
    queryKey: ["support", "chat", s?.id ?? "none", mark],
    enabled: !!s,
    queryFn: async () => {
      if (!s) return null;
      const { data, error } = await supabase.rpc("support_get", { _chat: s.id, _token: s.token, _mark: mark });
      if (error) throw error;
      return (data as ChatData | null) ?? null;
    },
  });

/** The signed-in customer's own chats (RLS keeps other people's chats out). */
export const myChatsQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ["support", "mine", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_chats").select("id, topic, product_name, order_number, status, unread_customer, last_message_at, last_sender").order("last_message_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },
  });

export async function startChat(input: { name: string; phone: string; body: string; image: string; context: ChatContext | null; topic: string }) {
  const c = input.context ?? {};
  const { data, error } = await supabase.rpc("support_start", {
    _name: input.name,
    _phone: input.phone,
    _body: input.body,
    _topic: input.topic || c.topic || "",
    _product_sku: c.productSku ?? "",
    _product_name: c.productName ?? "",
    _order_number: c.orderNumber ?? "",
    _image: input.image,
  });
  if (error) throw new Error(error.message);
  const r = data as { chat_id: string; token: string };
  const stored = { id: r.chat_id, token: r.token };
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
    localStorage.setItem(WHO_KEY, JSON.stringify({ name: input.name, phone: input.phone }));
  } catch { /* ignore */ }
  set({ stored, context: null });
  askAi(stored);
  return stored;
}

export async function sendChatMessage(s: Stored, body: string, image: string) {
  const { error } = await supabase.rpc("support_send", { _chat: s.id, _token: s.token, _body: body, _image: image });
  if (error) throw new Error(error.message);
  askAi(s);
}

/** Asks the server to answer with the AI (does nothing when AI is off for this chat). Never shows an error to the customer. */
export function askAi(s: Stored) {
  void requestAiReply({ data: { chatId: s.id, token: s.token } }).catch(() => undefined);
}

export async function requestHuman(s: Stored) {
  const { error } = await supabase.rpc("support_request_human", { _chat: s.id, _token: s.token });
  if (error) throw new Error(error.message);
}

export const photoUrl = (path: string) => supabase.storage.from("support").getPublicUrl(path).data.publicUrl;

/** Shrinks a photo in the browser (max 1280px, JPEG) and uploads it. Returns the stored path. */
export async function uploadPhoto(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Please choose a JPG, PNG or WebP photo.");
  if (file.size > 12 * 1024 * 1024) throw new Error("This photo is too large. Please choose one under 12 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
  if (!blob || blob.size > 5 * 1024 * 1024) throw new Error("Could not prepare this photo. Please try another one.");
  const path = `${crypto.randomUUID()}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("support").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export const TOPICS = ["Product question", "My order", "Size help", "Delivery", "Other"] as const;

export function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const t = d.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? t : `${d.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}, ${t}`;
}
