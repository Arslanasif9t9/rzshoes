// Server only. Runs the AI auto-reply for one support chat. Never import this from client code (use ai.functions.ts).
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { callGemini, parseAiJson, type CallResult, type KeyPatch, type KeyRow } from "@/lib/gemini-rotate";
import {
  buildSystemPrompt, decideEligibility, DOWN_TEXT, findOrderNumber, geminiBody, handoffReason, HANDOFF_TEXT, LIMIT_TEXT,
  type AiSettings, type OrderFact, type ProductFact, type StoreFacts,
} from "@/lib/ai-rules";

const FOREVER = "9999-12-31T00:00:00Z";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

/** A client that acts as the visitor (guest token or signed-in user) so the database's own rules decide who may touch a chat. */
function visitorClient(authHeader: string | null) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Missing Supabase environment variables.");
  const wrapped: typeof fetch = (input, init) => {
    const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
  return createClient<Database>(url, key, { global: { fetch: wrapped, headers: authHeader ? { Authorization: authHeader } : {} }, auth: { persistSession: false, autoRefreshToken: false, storage: undefined } });
}

export async function canAccessChat(chatId: string, token: string | null, authHeader: string | null) {
  const { data, error } = await visitorClient(authHeader).rpc("support_get", { _chat: chatId, _token: token, _mark: false });
  return !error && data != null;
}

export async function loadSettings(): Promise<AiSettings & { down: boolean }> {
  const { data, error } = await db.from("ai_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("AI settings are missing. Run the latest SQL file first.");
  return data as unknown as AiSettings & { down: boolean };
}

async function loadKeys(): Promise<KeyRow[]> {
  const { data } = await db.from("ai_keys").select("id, label, api_key, priority, status, cooldown_until, uses_today, uses_day").eq("is_active", true).order("priority", { ascending: true });
  return (data ?? []) as KeyRow[];
}

async function saveKey(key: KeyRow, patch: KeyPatch) {
  const usedToday = (key.uses_day === today() ? key.uses_today : 0) + 1;
  await db.from("ai_keys").update({ ...patch, uses_today: usedToday, uses_day: today() }).eq("id", key.id);
}

async function setDown(down: boolean, reason = "") {
  await db.from("ai_settings").update(down ? { down: true, down_reason: reason.slice(0, 500), down_at: new Date().toISOString() } : { down: false, down_reason: "", down_at: null }).eq("id", 1);
}

async function loadFacts() {
  const [{ data: st }, { data: pr }] = await Promise.all([
    db.from("store_settings").select("delivery_fee, free_delivery_threshold, delivery_estimate, contact_number, store_address").eq("id", 1).maybeSingle(),
    db.from("products").select("sku, name, price, sale_price, sizes, stock_quantity, categories(name)").eq("is_published", true).limit(150),
  ]);
  const store: StoreFacts = { delivery_fee: st?.delivery_fee ?? 250, free_delivery_threshold: st?.free_delivery_threshold ?? null, delivery_estimate: st?.delivery_estimate ?? "3-5 working days", contact_number: st?.contact_number ?? "", store_address: st?.store_address ?? "" };
  const products: ProductFact[] = (pr ?? []).map((p) => ({ sku: p.sku, name: p.name, category: (p.categories as { name?: string } | null)?.name ?? "", price: p.price, sale_price: p.sale_price, sizes: p.sizes ?? [], stock: p.stock_quantity ?? 0 }));
  return { store, products };
}

/** Order details are only given when the order number AND the chat's phone number match (same rule as Track Order). */
async function lookupOrder(text: string, phoneDigits: string): Promise<{ order: OrderFact | null; asked: string | null }> {
  const asked = findOrderNumber(text);
  if (!asked || phoneDigits.length < 10) return { order: null, asked };
  const { data } = await db.from("orders").select("order_number, status, total, courier, tracking_number, phone_digits, order_items(name, size, quantity)").eq("order_number", asked).maybeSingle();
  if (!data || data.phone_digits !== phoneDigits) return { order: null, asked };
  const items = (data.order_items ?? []).map((i) => `${i.quantity} x ${i.name}${i.size ? ` (size ${i.size})` : ""}`).join(", ");
  return { order: { order_number: data.order_number, status: data.status, total: data.total, courier: data.courier ?? "", tracking_number: data.tracking_number ?? "", items }, asked };
}

async function say(chatId: string, body: string) {
  await db.from("support_messages").insert({ chat_id: chatId, sender: "ai", body });
}
async function handOff(chatId: string, body: string) {
  await say(chatId, body);
  await db.from("support_chats").update({ needs_human: true, ai_paused_until: FOREVER }).eq("id", chatId);
}

export type AiOutcome = { status: "off" | "skipped" | "replied" | "handoff" | "failed" | "busy" | "nothing"; detail?: string };

/** The whole pipeline for one chat. Safe to call repeatedly: it only answers when the newest message is from the customer, and only one run per chat at a time. */
export async function runAiReply(chatId: string): Promise<AiOutcome> {
  const settings = await loadSettings();
  if (!settings.enabled) return { status: "off" };
  const { data: chat } = await db.from("support_chats").select("id, phone_digits, ai_mode, needs_human, blocked, ai_replies, ai_paused_until, ai_typing_until").eq("id", chatId).maybeSingle();
  if (!chat) return { status: "skipped", detail: "chat not found" };
  const { data: recent } = await db.from("support_messages").select("sender, body, image_path, created_at").eq("chat_id", chatId).order("created_at", { ascending: false }).limit(14);
  const msgs = (recent ?? []).slice().reverse();
  const last = msgs[msgs.length - 1];
  if (!last || last.sender !== "customer") return { status: "nothing" };

  const { data: rule } = chat.phone_digits ? await db.from("ai_phone_rules").select("mode").eq("phone_digits", chat.phone_digits).maybeSingle() : { data: null };
  const el = decideEligibility({
    settings,
    chat: { ai_mode: chat.ai_mode, needs_human: chat.needs_human, blocked: chat.blocked, ai_replies: chat.ai_replies, ai_paused_until: chat.ai_paused_until },
    phoneRule: (rule?.mode as "on" | "off" | undefined) ?? null,
    now: new Date(),
    lastCustomerAt: new Date(last.created_at),
  });
  if (!el.go) return { status: "skipped", detail: el.reason };

  // One run per chat at a time (also shows the customer the typing dots).
  const nowIso = new Date().toISOString();
  const { data: claim } = await db.from("support_chats").update({ ai_typing_until: new Date(Date.now() + 60_000).toISOString() }).eq("id", chatId).or(`ai_typing_until.is.null,ai_typing_until.lt.${nowIso}`).select("id").maybeSingle();
  if (!claim) return { status: "busy" };

  try {
    if (chat.ai_replies >= settings.max_replies_per_chat) { await handOff(chatId, LIMIT_TEXT); return { status: "handoff", detail: "reply limit" }; }
    const since = (ms: number) => new Date(Date.now() - ms).toISOString();
    const [{ count: lastMinute }, { count: lastDay }] = await Promise.all([
      db.from("support_messages").select("id", { count: "exact", head: true }).eq("sender", "ai").gt("created_at", since(60_000)),
      db.from("support_messages").select("id", { count: "exact", head: true }).eq("sender", "ai").gt("created_at", since(86_400_000)),
    ]);
    if ((lastMinute ?? 0) >= settings.max_per_minute) return { status: "busy", detail: "per-minute limit" };
    if ((lastDay ?? 0) >= settings.daily_cap) { await handOff(chatId, LIMIT_TEXT); return { status: "handoff", detail: "daily cap" }; }

    const why = handoffReason(last.body, !!last.image_path);
    if (why) { await handOff(chatId, HANDOFF_TEXT); return { status: "handoff", detail: why }; }

    const keys = await loadKeys();
    const [{ store, products }, { order, asked }] = await Promise.all([loadFacts(), lookupOrder(last.body, chat.phone_digits ?? "")]);
    const system = buildSystemPrompt({ store, extra: settings.extra_instructions, products, order, orderAsked: asked });
    const history = msgs.map((m) => ({ role: (m.sender === "customer" ? "user" : "model") as "user" | "model", text: (m.body || (m.image_path ? "[photo]" : "")).slice(0, 800) })).filter((h) => h.text);
    if (settings.min_delay_seconds > 0) await sleep(settings.min_delay_seconds * 1000);

    const res = await callGemini({ keys, model: settings.model, body: geminiBody(system, history), onKey: saveKey });
    return await finish(chatId, settings, res);
  } finally {
    await db.from("support_chats").update({ ai_typing_until: null }).eq("id", chatId);
  }
}

async function finish(chatId: string, settings: AiSettings & { down: boolean }, res: CallResult): Promise<AiOutcome> {
  if (res.ok) {
    const out = parseAiJson(res.text);
    const reply = out.reply.slice(0, 1500) || HANDOFF_TEXT;
    if (settings.down) await setDown(false);
    await say(chatId, reply);
    await db.from("support_chats").update(out.handoff ? { needs_human: true, ai_paused_until: FOREVER } : {}).eq("id", chatId);
    const { data: c } = await db.from("support_chats").select("ai_replies").eq("id", chatId).single();
    await db.from("support_chats").update({ ai_replies: (c?.ai_replies ?? 0) + 1 }).eq("id", chatId);
    if (out.handoff) await say(chatId, HANDOFF_TEXT);
    return { status: out.handoff ? "handoff" : "replied" };
  }
  if (res.kind === "blocked" || res.kind === "bad_request") {
    // Not a key problem. Hand this chat to the team; keep the AI marked as working unless the model name is wrong for everyone.
    if (res.kind === "bad_request" && /^\d{3}:/.test(res.detail)) await setDown(true, `Gemini rejected the request: ${res.detail}. Check the model name in AI settings.`);
    await handOff(chatId, res.kind === "blocked" ? HANDOFF_TEXT : DOWN_TEXT);
    return { status: "failed", detail: res.detail };
  }
  // No usable key at all: tell the admin loudly, tell the customer nicely.
  await setDown(true, res.kind === "no_keys" ? res.detail : `Every API key failed. ${res.detail}`);
  await handOff(chatId, DOWN_TEXT);
  return { status: "failed", detail: res.detail };
}

/** Admin tools. */
export async function testOneKey(keyId: string): Promise<{ ok: boolean; message: string }> {
  const { data } = await db.from("ai_keys").select("id, label, api_key, priority, status, cooldown_until, uses_today, uses_day").eq("id", keyId).maybeSingle();
  if (!data) return { ok: false, message: "Key not found." };
  const settings = await loadSettings();
  const res = await callGemini({ keys: [data as KeyRow], model: settings.model, ignoreCooldown: true, onKey: saveKey, body: { contents: [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }], generationConfig: { maxOutputTokens: 20 } } });
  if (res.ok) return { ok: true, message: `Works. Gemini answered: ${res.text.slice(0, 40)}` };
  return { ok: false, message: res.detail };
}

export async function testFullReply(question: string): Promise<{ ok: boolean; reply?: string; handoff?: boolean; keyLabel?: string; message?: string }> {
  const settings = await loadSettings();
  const keys = await loadKeys();
  const { store, products } = await loadFacts();
  const { order, asked } = { order: null, asked: findOrderNumber(question) };
  const system = buildSystemPrompt({ store, extra: settings.extra_instructions, products, order, orderAsked: asked });
  const res = await callGemini({ keys, model: settings.model, body: geminiBody(system, [{ role: "user", text: question.slice(0, 800) }]), onKey: saveKey });
  if (!res.ok) {
    if (res.kind === "all_failed" || res.kind === "no_keys") await setDown(true, res.kind === "no_keys" ? res.detail : `Every API key failed. ${res.detail}`);
    return { ok: false, message: res.detail };
  }
  if (settings.down) await setDown(false);
  const out = parseAiJson(res.text);
  return { ok: true, reply: out.reply, handoff: out.handoff, keyLabel: res.keyLabel };
}
