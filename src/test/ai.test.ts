import { describe, expect, it } from "vitest";
import { callGemini, classifyFailure, nextPacificMidnight, parseAiJson, type KeyPatch, type KeyRow } from "@/lib/gemini-rotate";
import { buildSystemPrompt, decideEligibility, findOrderNumber, geminiBody, handoffReason, insideHours, type AiSettings, type ChatFacts } from "@/lib/ai-rules";

const key = (id: string, priority: number, extra: Partial<KeyRow> = {}): KeyRow => ({ id, label: `Key ${id}`, api_key: `AIza-${id}`, priority, status: "unknown", cooldown_until: null, uses_today: 0, uses_day: null, ...extra });
const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), { status: 200 });
const fail = (status: number, message: string) => new Response(JSON.stringify({ error: { message } }), { status });
const fakeFetch = (queue: (Response | Error)[], used: string[] = []) => (async (_u: unknown, init?: RequestInit) => {
  used.push(String((init?.headers as Record<string, string>)["x-goog-api-key"]));
  const next = queue.shift();
  if (!next) throw new Error("no more responses");
  if (next instanceof Error) throw next;
  return next;
}) as unknown as typeof fetch;

describe("key fallback", () => {
  it("uses the first key when it works", async () => {
    const used: string[] = [];
    const r = await callGemini({ keys: [key("b", 2), key("a", 1)], model: "m", body: {}, fetchImpl: fakeFetch([ok("hi")], used) });
    expect(r).toMatchObject({ ok: true, text: "hi", keyId: "a", attempts: 1 });
    expect(used).toEqual(["AIza-a"]);
  });
  it("moves to the next key when the daily quota is finished, and rests the first one", async () => {
    const patches: Record<string, KeyPatch> = {};
    const r = await callGemini({ keys: [key("a", 1), key("b", 2)], model: "m", body: {}, fetchImpl: fakeFetch([fail(429, "Quota exceeded: generate_content_free_tier_requests PerDay"), ok("from b")]), onKey: (k, p) => { patches[k.id] = p; } });
    expect(r).toMatchObject({ ok: true, keyId: "b", attempts: 2 });
    expect(patches["a"]).toMatchObject({ status: "cooling" });
    expect(new Date(patches["a"]!.cooldown_until!).getTime()).toBeGreaterThan(Date.now());
    expect(patches["b"]).toMatchObject({ status: "ok" });
  });
  it("marks a rejected key invalid and continues", async () => {
    const patches: Record<string, KeyPatch> = {};
    const r = await callGemini({ keys: [key("a", 1), key("b", 2)], model: "m", body: {}, fetchImpl: fakeFetch([fail(400, "API key not valid. Please pass a valid API key."), ok("fine")]), onKey: (k, p) => { patches[k.id] = p; } });
    expect(r.ok).toBe(true);
    expect(patches["a"]).toMatchObject({ status: "invalid" });
  });
  it("treats a network error as temporary and tries the next key", async () => {
    const r = await callGemini({ keys: [key("a", 1), key("b", 2)], model: "m", body: {}, fetchImpl: fakeFetch([new Error("socket hang up"), ok("fine")]) });
    expect(r).toMatchObject({ ok: true, keyId: "b" });
  });
  it("skips keys that are resting", async () => {
    const used: string[] = [];
    const future = new Date(Date.now() + 3600_000).toISOString();
    const r = await callGemini({ keys: [key("a", 1, { cooldown_until: future, status: "cooling" }), key("b", 2)], model: "m", body: {}, fetchImpl: fakeFetch([ok("x")], used) });
    expect(r.ok).toBe(true);
    expect(used).toEqual(["AIza-b"]);
  });
  it("reports all_failed when every key fails", async () => {
    const r = await callGemini({ keys: [key("a", 1), key("b", 2)], model: "m", body: {}, fetchImpl: fakeFetch([fail(429, "Quota exceeded PerDay"), fail(403, "forbidden")]) });
    expect(r).toMatchObject({ ok: false, kind: "all_failed", attempts: 2 });
  });
  it("reports no_keys when there is nothing to try", async () => {
    expect(await callGemini({ keys: [], model: "m", body: {} })).toMatchObject({ ok: false, kind: "no_keys" });
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(await callGemini({ keys: [key("a", 1, { cooldown_until: future })], model: "m", body: {} })).toMatchObject({ ok: false, kind: "no_keys" });
  });
  it("does not rotate on a bad request (for example a wrong model name)", async () => {
    const used: string[] = [];
    const r = await callGemini({ keys: [key("a", 1), key("b", 2)], model: "nope", body: {}, fetchImpl: fakeFetch([fail(404, "models/nope is not found")], used) });
    expect(r).toMatchObject({ ok: false, kind: "bad_request" });
    expect(used).toHaveLength(1);
  });
  it("reports a safety block", async () => {
    const blocked = new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 });
    expect(await callGemini({ keys: [key("a", 1)], model: "m", body: {}, fetchImpl: fakeFetch([blocked]) })).toMatchObject({ ok: false, kind: "blocked" });
  });
  it("can test a resting key when asked to ignore the cool-down", async () => {
    const future = new Date(Date.now() + 3600_000).toISOString();
    const r = await callGemini({ keys: [key("a", 1, { cooldown_until: future })], model: "m", body: {}, ignoreCooldown: true, fetchImpl: fakeFetch([ok("alive")]) });
    expect(r.ok).toBe(true);
  });
});

describe("helpers", () => {
  it("separates daily quota from per-minute limits", () => {
    expect(classifyFailure(429, '{"error":{"message":"Quota exceeded for metric requests_per_day"}}').kind).toBe("quota_day");
    expect(classifyFailure(429, '{"error":{"message":"Resource has been exhausted (e.g. check quota)."}}').kind).toBe("rate");
    expect(classifyFailure(503, "overloaded").kind).toBe("transient");
  });
  it("next Pacific midnight is within 24 hours", () => {
    const now = new Date();
    const d = nextPacificMidnight(now).getTime() - now.getTime();
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThanOrEqual(86_400_000);
  });
  it("parses the model's JSON, with or without code fences, and plain text", () => {
    expect(parseAiJson('{"reply":"Hello","handoff":true}')).toEqual({ reply: "Hello", handoff: true });
    expect(parseAiJson('```json\n{"reply":"Hi","handoff":false}\n```')).toEqual({ reply: "Hi", handoff: false });
    expect(parseAiJson("Just text")).toEqual({ reply: "Just text", handoff: false });
  });
});

const S: AiSettings = { enabled: true, scope: "everyone", timing: "always", hours_start: "10:00", hours_end: "21:00", slow_minutes: 10, pause_hours: 6, model: "m", extra_instructions: "", max_replies_per_chat: 8, max_per_minute: 20, daily_cap: 500, min_delay_seconds: 2 };
const C: ChatFacts = { ai_mode: "auto", needs_human: false, blocked: false, ai_replies: 0, ai_paused_until: null };
const now = new Date("2026-10-20T10:00:00Z"); // 15:00 in Karachi
const elig = (s: Partial<AiSettings>, c: Partial<ChatFacts>, rule: "on" | "off" | null = null, last = new Date(now.getTime() - 1000)) => decideEligibility({ settings: { ...S, ...s }, chat: { ...C, ...c }, phoneRule: rule, now, lastCustomerAt: last });

describe("who gets an AI reply", () => {
  it("everyone when on", () => expect(elig({}, {}).go).toBe(true));
  it("nobody when the master switch is off, even for a customer set to On", () => expect(elig({ enabled: false }, { ai_mode: "on" }, "on").go).toBe(false));
  it("respects the per-chat switch", () => { expect(elig({}, { ai_mode: "off" }).go).toBe(false); expect(elig({ scope: "selected" }, { ai_mode: "on" }).go).toBe(true); });
  it("respects the per-customer rule", () => { expect(elig({}, {}, "off").go).toBe(false); expect(elig({ scope: "selected" }, {}, "on").go).toBe(true); expect(elig({ scope: "selected" }, {}, null).go).toBe(false); });
  it("a chat set to On overrides a customer set to Off", () => expect(elig({}, { ai_mode: "on" }, "off").go).toBe(true));
  it("stays quiet when a human is needed, the chat is blocked, or a human replied recently", () => {
    expect(elig({}, { needs_human: true }).go).toBe(false);
    expect(elig({}, { blocked: true }).go).toBe(false);
    expect(elig({}, { ai_paused_until: new Date(now.getTime() + 3600_000).toISOString() }).go).toBe(false);
    expect(elig({}, { ai_paused_until: new Date(now.getTime() - 3600_000).toISOString() }).go).toBe(true);
  });
  it("outside-hours mode answers only at night (Karachi time)", () => {
    expect(elig({ timing: "outside_hours" }, {}).go).toBe(false);
    const night = new Date("2026-10-20T20:00:00Z"); // 01:00 in Karachi
    expect(decideEligibility({ settings: { ...S, timing: "outside_hours" }, chat: C, phoneRule: null, now: night, lastCustomerAt: night }).go).toBe(true);
    expect(insideHours(new Date("2026-10-20T18:00:00Z"), "22:00", "06:00")).toBe(true);
  });
  it("slow-reply mode waits for the team first", () => {
    expect(elig({ timing: "slow_reply" }, {}).go).toBe(false);
    expect(elig({ timing: "slow_reply" }, {}, null, new Date(now.getTime() - 11 * 60_000)).go).toBe(true);
  });
});

describe("hand-over and prompt", () => {
  it("hands over for photos, people and complaints, not for simple questions", () => {
    expect(handoffReason("hi", true)).toBe("photo");
    expect(handoffReason("I want to talk to a human", false)).toBeTruthy();
    expect(handoffReason("I want a refund, the shoes are damaged", false)).toBeTruthy();
    expect(handoffReason("Is size 38 available?", false)).toBeNull();
  });
  it("finds order numbers", () => { expect(findOrderNumber("my order rz1001 please")).toBe("RZ1001"); expect(findOrderNumber("RZ 2044?")).toBe("RZ2044"); expect(findOrderNumber("no number")).toBeNull(); });
  it("prompt contains store facts, products and the safety rules", () => {
    const p = buildSystemPrompt({ store: { delivery_fee: 250, free_delivery_threshold: 5000, delivery_estimate: "3-5 working days", contact_number: "923700180095", store_address: "Narowal" }, extra: "Be extra polite.", products: [{ sku: "RZ-101", name: "Crystal Heel", category: "Heels", price: 2950, sale_price: null, sizes: ["38"], stock: 3 }], order: null, orderAsked: "RZ9999" });
    expect(p).toContain("RZ-101 | Crystal Heel");
    expect(p).toContain("only 3 left");
    expect(p).toContain("Be extra polite.");
    expect(p).toContain("Never promise discounts");
    expect(p).toContain("no order with that number exists");
  });
  it("builds Gemini turns that start with the user and alternate", () => {
    const b = geminiBody("sys", [{ role: "model", text: "hello" }, { role: "user", text: "a" }, { role: "user", text: "b" }, { role: "model", text: "c" }, { role: "user", text: "d" }]);
    expect(b.contents.map((c) => c.role)).toEqual(["user", "model", "user"]);
    expect(b.contents[0]!.parts[0]!.text).toBe("a\nb");
  });
});
