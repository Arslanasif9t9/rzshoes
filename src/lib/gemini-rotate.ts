/** Gemini REST call with automatic fallback between several API keys. Pure logic (no database), so it can be tested with a fake fetch. */
export type KeyRow = { id: string; label: string; api_key: string; priority: number; status: string; cooldown_until: string | null; uses_today: number; uses_day: string | null };
export type KeyPatch = { status: "ok" | "cooling" | "invalid" | "error"; cooldown_until: string | null; last_error: string; last_used_at: string; last_ok_at?: string };
export type FailKind = "quota_day" | "rate" | "invalid" | "transient" | "bad_request";
export type CallResult =
  | { ok: true; text: string; keyId: string; keyLabel: string; attempts: number }
  | { ok: false; kind: "no_keys" | "all_failed" | "bad_request" | "blocked"; detail: string; attempts: number };

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/** Google's free daily quota resets at midnight Pacific time. */
export function nextPacificMidnight(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(now);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const elapsed = n("hour") * 3600 + n("minute") * 60 + n("second");
  return new Date(now.getTime() + (86400 - elapsed) * 1000);
}

export function classifyFailure(status: number, bodyText: string): { kind: FailKind; message: string } {
  let message = bodyText.slice(0, 300);
  try {
    const j = JSON.parse(bodyText);
    if (j?.error?.message) message = String(j.error.message).slice(0, 300);
  } catch { /* keep raw text */ }
  const t = `${bodyText} ${message}`.toLowerCase();
  if (status === 429) return { kind: /per[\s_]?day|daily/.test(t) ? "quota_day" : "rate", message };
  if (status === 401 || status === 403 || (status === 400 && /api key not valid|api_key_invalid|api key expired|expired/.test(t))) return { kind: "invalid", message };
  if (status >= 500 || status === 408 || status === 0) return { kind: "transient", message };
  return { kind: "bad_request", message };
}

export function extractText(json: unknown): { text: string; blocked: boolean } {
  const j = json as { promptFeedback?: { blockReason?: string }; candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[] };
  const c = j?.candidates?.[0];
  const text = (c?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
  const blocked = !!j?.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(c?.finishReason ?? "");
  return { text, blocked };
}

/** Reads the model's JSON answer ({reply, handoff}); falls back to plain text if the model ignored the format. */
export function parseAiJson(text: string): { reply: string; handoff: boolean } {
  const clean = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const j = JSON.parse(clean);
    if (typeof j?.reply === "string") return { reply: j.reply.trim(), handoff: j.handoff === true };
  } catch { /* not JSON */ }
  return { reply: clean, handoff: false };
}

type Opts = {
  keys: KeyRow[];
  model: string;
  body: unknown;
  now?: Date;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  ignoreCooldown?: boolean;
  /** Called after every attempt so the caller can save the key's new state. */
  onKey?: (key: KeyRow, patch: KeyPatch) => Promise<void> | void;
};

export async function callGemini(o: Opts): Promise<CallResult> {
  const now = o.now ?? new Date();
  const f = o.fetchImpl ?? fetch;
  const ready = [...o.keys]
    .sort((a, b) => a.priority - b.priority)
    .filter((k) => o.ignoreCooldown || !k.cooldown_until || new Date(k.cooldown_until).getTime() <= now.getTime());
  if (ready.length === 0) return { ok: false, kind: "no_keys", detail: o.keys.length === 0 ? "No active API keys." : "All keys are resting or invalid.", attempts: 0 };

  const errors: string[] = [];
  let attempts = 0;
  for (const key of ready) {
    attempts += 1;
    const stamp = new Date().toISOString();
    let status = 0;
    let bodyText = "";
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 12000);
      const res = await f(`${ENDPOINT}/${encodeURIComponent(o.model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key.api_key },
        body: JSON.stringify(o.body),
        signal: ctl.signal,
      });
      status = res.status;
      bodyText = await res.text();
      clearTimeout(timer);
    } catch (e) {
      status = 0;
      bodyText = e instanceof Error ? e.message : "network error";
    }

    if (status === 200) {
      let parsed: { text: string; blocked: boolean } = { text: "", blocked: false };
      try { parsed = extractText(JSON.parse(bodyText)); } catch { /* handled below */ }
      await o.onKey?.(key, { status: "ok", cooldown_until: null, last_error: "", last_used_at: stamp, last_ok_at: stamp });
      if (parsed.blocked) return { ok: false, kind: "blocked", detail: "The answer was blocked by Google's safety filter.", attempts };
      if (!parsed.text) return { ok: false, kind: "bad_request", detail: "Gemini returned an empty answer.", attempts };
      return { ok: true, text: parsed.text, keyId: key.id, keyLabel: key.label, attempts };
    }

    const fail = classifyFailure(status, bodyText);
    if (fail.kind === "bad_request") {
      // Not the key's fault (wrong model name, bad request): rotating would not help.
      await o.onKey?.(key, { status: "ok", cooldown_until: null, last_error: "", last_used_at: stamp });
      return { ok: false, kind: "bad_request", detail: `${status}: ${fail.message}`, attempts };
    }
    errors.push(`${key.label}: ${fail.message}`);
    if (fail.kind === "quota_day") await o.onKey?.(key, { status: "cooling", cooldown_until: nextPacificMidnight(now).toISOString(), last_error: `Daily quota finished. ${fail.message}`, last_used_at: stamp });
    else if (fail.kind === "rate") await o.onKey?.(key, { status: "cooling", cooldown_until: new Date(now.getTime() + 60_000).toISOString(), last_error: `Too many requests. ${fail.message}`, last_used_at: stamp });
    else if (fail.kind === "invalid") await o.onKey?.(key, { status: "invalid", cooldown_until: new Date(now.getTime() + 24 * 3600_000).toISOString(), last_error: `Key rejected. ${fail.message}`, last_used_at: stamp });
    else await o.onKey?.(key, { status: "error", cooldown_until: new Date(now.getTime() + 30_000).toISOString(), last_error: `Temporary problem. ${fail.message}`, last_used_at: stamp });
  }
  return { ok: false, kind: "all_failed", detail: errors.join(" | ").slice(0, 600), attempts };
}
