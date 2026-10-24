import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, Bot, KeyRound, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminTestKey, adminTestReply } from "@/lib/ai.functions";
import { aiKeysQuery, aiRulesQuery, aiSettingsQuery, type KeyStatusRow } from "@/lib/admin-support";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const sel = "h-9 w-full border border-input bg-background px-2 text-sm";
const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return <section className="border border-border bg-card p-4"><h2 className="text-lg text-primary">{title}</h2>{hint && <p className="mb-3 text-xs text-muted-foreground">{hint}</p>}<div className={hint ? "" : "mt-3"}>{children}</div></section>;
}

export function AdminAi() {
  const qc = useQueryClient();
  const settings = useQuery(aiSettingsQuery);
  const s = settings.data;
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin", "ai-settings"] }); void qc.invalidateQueries({ queryKey: ["admin", "ai-alert"] }); };
  if (settings.isError) return <p className="border border-destructive/50 p-4 text-sm text-destructive">AI settings could not load. Please run the latest SQL file first.</p>;
  if (!s) return <Loader2 className="mx-auto mt-10 size-5 animate-spin text-primary" />;

  async function toggleMaster(on: boolean) {
    const { error } = await supabase.from("ai_settings").update({ enabled: on }).eq("id", 1);
    if (error) { toast.error(error.message); return; }
    toast.success(on ? "AI auto-reply is ON" : "AI auto-reply is OFF");
    refresh();
  }

  return (
    <div className="grid gap-6">
      {s.down && <DownBox reason={s.down_reason} since={s.down_at} onFixed={refresh} />}
      <Card title="AI auto-reply" hint="When on, the AI answers customer chats using your store information, products and order status. Your own reply to a chat pauses the AI there.">
        <div className="flex items-center justify-between gap-3 border border-border p-3">
          <div><p className="font-medium">{s.enabled ? "AI auto-reply is ON" : "AI auto-reply is OFF"}</p><p className="text-xs text-muted-foreground">Master switch. Off means the AI never answers, for anyone.</p></div>
          <Switch checked={s.enabled} onCheckedChange={toggleMaster} aria-label="AI auto-reply on or off" />
        </div>
      </Card>
      <RulesForm key={s.updated_at} s={s} onSaved={refresh} />
      <KeysCard />
      <PhoneRules />
      <TestBox onChecked={refresh} />
    </div>
  );
}

function DownBox({ reason, since, onFixed }: { reason: string; since: string | null; onFixed: () => void }) {
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    try {
      const r = await adminTestReply({ data: { question: "Do you deliver in Pakistan?" } });
      if (r.ok) toast.success("AI is working again."); else toast.error(r.message ?? "Still not working.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Test failed"); }
    setBusy(false);
    onFixed();
  }
  return (
    <div role="alert" className="border-2 border-destructive bg-destructive/10 p-4">
      <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="size-5" /> AI auto-reply is NOT working{since ? ` (since ${timeOf(since)})` : ""}</p>
      <p className="mt-1 text-sm">{reason || "Unknown problem."}</p>
      <p className="mt-2 text-xs text-muted-foreground">Customers are told that our team will reply. Please answer chats yourself, add or fix an API key below, then press Retry.</p>
      <Button className="mt-3" size="sm" disabled={busy} onClick={retry}>{busy ? "Testing…" : "Retry now"}</Button>
    </div>
  );
}

type S = NonNullable<ReturnType<typeof useQuery<Awaited<ReturnType<NonNullable<typeof aiSettingsQuery.queryFn>>>>>["data"]>;

function RulesForm({ s, onSaved }: { s: S; onSaved: () => void }) {
  const [scope, setScope] = useState(s.scope);
  const [timing, setTiming] = useState(s.timing);
  const [hs, setHs] = useState(s.hours_start);
  const [he, setHe] = useState(s.hours_end);
  const [slow, setSlow] = useState(String(s.slow_minutes));
  const [pause, setPause] = useState(String(s.pause_hours));
  const [model, setModel] = useState(s.model);
  const [extra, setExtra] = useState(s.extra_instructions);
  const [maxChat, setMaxChat] = useState(String(s.max_replies_per_chat));
  const [maxMin, setMaxMin] = useState(String(s.max_per_minute));
  const [daily, setDaily] = useState(String(s.daily_cap));
  const [delay, setDelay] = useState(String(s.min_delay_seconds));
  const [busy, setBusy] = useState(false);
  const n = (v: string) => Math.round(Number(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!model.trim()) { toast.error("Please enter the Gemini model name."); return; }
    setBusy(true);
    const { error } = await supabase.from("ai_settings").update({
      scope: scope as "everyone" | "selected", timing: timing as "always" | "outside_hours" | "slow_reply", hours_start: hs, hours_end: he,
      slow_minutes: n(slow), pause_hours: n(pause), model: model.trim(), extra_instructions: extra.trim(),
      max_replies_per_chat: n(maxChat), max_per_minute: n(maxMin), daily_cap: n(daily), min_delay_seconds: n(delay), updated_at: new Date().toISOString(),
    }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message.includes("check") ? "One of the numbers is out of range. Please check the limits." : error.message); return; }
    toast.success("AI settings saved");
    onSaved();
  }
  const field = "space-y-1.5";
  return (
    <Card title="Rules" hint="Who gets an AI reply, and when. A chat or customer set to On/Off in the chat window overrides these.">
      <form onSubmit={save} className="grid max-w-xl gap-4">
        <div className={field}><Label htmlFor="ai-scope">Who gets AI replies</Label>
          <select id="ai-scope" className={sel} value={scope} onChange={(e) => setScope(e.target.value as typeof scope)}><option value="everyone">Everyone</option><option value="selected">Only customers and chats I set to "AI On"</option></select></div>
        <div className={field}><Label htmlFor="ai-timing">When</Label>
          <select id="ai-timing" className={sel} value={timing} onChange={(e) => setTiming(e.target.value as typeof timing)}><option value="always">Always</option><option value="outside_hours">Only outside my working hours</option><option value="slow_reply">Only if the team has not replied for a while</option></select></div>
        {timing === "outside_hours" && <div className="grid grid-cols-2 gap-3"><div className={field}><Label htmlFor="ai-hs">Working hours start</Label><Input id="ai-hs" type="time" value={hs} onChange={(e) => setHs(e.target.value)} /></div><div className={field}><Label htmlFor="ai-he">Working hours end</Label><Input id="ai-he" type="time" value={he} onChange={(e) => setHe(e.target.value)} /></div><p className="col-span-2 text-xs text-muted-foreground">Pakistan time. The AI answers outside these hours.</p></div>}
        {timing === "slow_reply" && <div className={field}><Label htmlFor="ai-slow">Minutes to wait for the team first</Label><Input id="ai-slow" type="number" min={1} max={240} value={slow} onChange={(e) => setSlow(e.target.value)} /><p className="text-xs text-muted-foreground">This works while the customer keeps the chat window open.</p></div>}
        <div className={field}><Label htmlFor="ai-pause">After you reply, pause the AI in that chat for (hours)</Label><Input id="ai-pause" type="number" min={0} max={168} value={pause} onChange={(e) => setPause(e.target.value)} /><p className="text-xs text-muted-foreground">0 means: stay off in that chat until you turn the AI back on.</p></div>
        <div className={field}><Label htmlFor="ai-extra">Extra instructions for the AI</Label><Textarea id="ai-extra" rows={6} maxLength={3000} placeholder={"Examples:\nOur return policy: exchange within 7 days if unused.\nAlways end with: Thank you for choosing R.Z Shoes.\nNever discuss prices of other brands."} value={extra} onChange={(e) => setExtra(e.target.value)} /><p className="text-xs text-muted-foreground">The AI already knows your products, stock, delivery charges and contact details.</p></div>
        <div className="grid grid-cols-2 gap-3">
          <div className={field}><Label htmlFor="ai-mc">Max AI replies per chat</Label><Input id="ai-mc" type="number" min={1} max={50} value={maxChat} onChange={(e) => setMaxChat(e.target.value)} /></div>
          <div className={field}><Label htmlFor="ai-mm">Max AI replies per minute (whole site)</Label><Input id="ai-mm" type="number" min={1} max={200} value={maxMin} onChange={(e) => setMaxMin(e.target.value)} /></div>
          <div className={field}><Label htmlFor="ai-dc">Max AI replies per day</Label><Input id="ai-dc" type="number" min={10} max={10000} value={daily} onChange={(e) => setDaily(e.target.value)} /></div>
          <div className={field}><Label htmlFor="ai-dl">Typing pause (seconds)</Label><Input id="ai-dl" type="number" min={0} max={10} value={delay} onChange={(e) => setDelay(e.target.value)} /></div>
        </div>
        <div className={field}><Label htmlFor="ai-model">Gemini model name</Label><Input id="ai-model" value={model} onChange={(e) => setModel(e.target.value)} /><p className="text-xs text-muted-foreground">Google renames models from time to time. If the test below says the model is not found, copy a current name from ai.google.dev/gemini-api/docs/models.</p></div>
        <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save rules"}</Button>
      </form>
    </Card>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  ok: { label: "Working", cls: "bg-green-600 text-white" },
  unknown: { label: "Not tested", cls: "bg-muted text-foreground" },
  cooling: { label: "Resting", cls: "bg-amber-500 text-white" },
  error: { label: "Temporary problem", cls: "bg-amber-500 text-white" },
  invalid: { label: "Key rejected", cls: "bg-destructive text-white" },
};

function KeysCard() {
  const qc = useQueryClient();
  const keys = useQuery(aiKeysQuery);
  const list = keys.data ?? [];
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const reload = () => { void qc.invalidateQueries({ queryKey: ["admin", "ai-keys"] }); void qc.invalidateQueries({ queryKey: ["admin", "ai-alert"] }); };

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const k = value.trim();
    if (k.length < 20) { toast.error("That does not look like a full Gemini API key."); return; }
    setBusy(true);
    const { error } = await supabase.from("ai_keys").insert({ label: label.trim() || `Key ${list.length + 1}`, api_key: k, priority: (list.at(-1)?.priority ?? 0) + 10 });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setLabel(""); setValue("");
    toast.success("Key added. Press Test to check it.");
    reload();
  }
  async function test(k: KeyStatusRow) {
    setTesting(k.id);
    try {
      const r = await adminTestKey({ data: { keyId: k.id } });
      if (r.ok) toast.success(`${k.label}: ${r.message}`); else toast.error(`${k.label}: ${r.message}`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Test failed"); }
    setTesting(null);
    reload();
  }
  async function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const order = list.map((k) => k.id);
    [order[i], order[j]] = [order[j]!, order[i]!];
    const res = await Promise.all(order.map((id, idx) => supabase.from("ai_keys").update({ priority: (idx + 1) * 10 }).eq("id", id)));
    if (res.some((r) => r.error)) toast.error("Could not reorder the keys.");
    reload();
  }
  async function toggle(k: KeyStatusRow, on: boolean) {
    const { error } = await supabase.from("ai_keys").update({ is_active: on }).eq("id", k.id);
    if (error) toast.error(error.message);
    reload();
  }
  async function remove(k: KeyStatusRow) {
    if (!window.confirm(`Delete ${k.label} (ends ${k.key_hint ?? "????"})?`)) return;
    const { error } = await supabase.from("ai_keys").delete().eq("id", k.id);
    if (error) toast.error(error.message);
    reload();
  }

  return (
    <Card title="Gemini API keys" hint="The AI uses key 1 first. If its free limit finishes or it stops working, it moves to key 2, then 3, by itself. Customers notice nothing. Keys are never shown again after saving.">
      <ul className="divide-y divide-border border border-border">
        {list.length === 0 && <li className="p-4 text-sm text-muted-foreground">No keys yet. Add your first Gemini key below.</li>}
        {list.map((k, i) => {
          const st = STATUS[k.status] ?? STATUS["unknown"]!;
          const resting = k.cooldown_until && new Date(k.cooldown_until).getTime() > Date.now();
          return (
            <li key={k.id} className={`grid gap-2 p-3 ${k.is_active ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-bold">{i + 1}</span>
                <p className="font-medium">{k.label}</p>
                <code className="text-xs text-muted-foreground">••••{k.key_hint}</code>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${st.cls}`}>{k.is_active ? st.label : "Switched off"}</span>
                <span className="text-xs text-muted-foreground">used today: {k.uses_day === new Date().toISOString().slice(0, 10) ? k.uses_today : 0}</span>
                <div className="ml-auto flex items-center gap-1">
                  <Button type="button" size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button type="button" size="icon" variant="ghost" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                  <Switch checked={k.is_active} onCheckedChange={(v) => toggle(k, v)} aria-label={`Use ${k.label}`} />
                  <Button type="button" size="sm" variant="outline" disabled={testing === k.id} onClick={() => test(k)}>{testing === k.id ? <Loader2 className="animate-spin" /> : <KeyRound />} Test</Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${k.label}`} onClick={() => remove(k)}><Trash2 /></Button>
                </div>
              </div>
              {resting && <p className="text-xs text-amber-600">Resting until {timeOf(k.cooldown_until)}. The AI skips it until then.</p>}
              {k.last_error && k.status !== "ok" && <p className={`text-xs ${k.status === "invalid" ? "text-destructive" : "text-muted-foreground"}`}>{k.last_error}</p>}
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="mt-4 grid max-w-xl gap-3">
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Input placeholder="Label (e.g. Main)" aria-label="Key label" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
          <Input type="password" autoComplete="off" placeholder="Paste Gemini API key" aria-label="Gemini API key" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || !value.trim()} className="w-fit">{busy ? "Adding…" : "Add key"}</Button>
        <p className="text-xs text-muted-foreground">Get free keys at aistudio.google.com. Use a different Google account or project for each key, because limits are counted per project.</p>
      </form>
    </Card>
  );
}

function PhoneRules() {
  const qc = useQueryClient();
  const rules = useQuery(aiRulesQuery);
  const [phone, setPhone] = useState("");
  const [mode, setMode] = useState<"on" | "off">("on");
  const reload = () => void qc.invalidateQueries({ queryKey: ["admin", "ai-rules"] });
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length < 10) { toast.error("Please enter a full phone number."); return; }
    const { error } = await supabase.from("ai_phone_rules").upsert({ phone_digits: digits, mode }, { onConflict: "phone_digits" });
    if (error) { toast.error(error.message); return; }
    setPhone(""); toast.success("Customer rule saved"); reload();
  }
  async function remove(d: string) {
    const { error } = await supabase.from("ai_phone_rules").delete().eq("phone_digits", d);
    if (error) toast.error(error.message);
    reload();
  }
  return (
    <Card title="Specific customers" hint="Set AI always On or Never for one phone number. You can also do this inside any chat.">
      <ul className="divide-y divide-border border border-border">
        {(rules.data ?? []).length === 0 && <li className="p-3 text-sm text-muted-foreground">No customer rules.</li>}
        {(rules.data ?? []).map((r) => (
          <li key={r.phone_digits} className="flex items-center gap-3 p-3 text-sm"><span className="font-medium">0{r.phone_digits}</span><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${r.mode === "on" ? "bg-green-600 text-white" : "bg-destructive text-white"}`}>{r.mode === "on" ? "AI ALWAYS ON" : "AI NEVER"}</span><Button className="ml-auto" size="icon" variant="ghost" aria-label="Remove rule" onClick={() => remove(r.phone_digits)}><Trash2 /></Button></li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-3 flex max-w-xl flex-wrap gap-2">
        <Input className="min-w-40 flex-1" inputMode="tel" placeholder="0300 1234567" aria-label="Customer phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <select className={`${sel} w-40`} aria-label="Rule" value={mode} onChange={(e) => setMode(e.target.value as "on" | "off")}><option value="on">AI always on</option><option value="off">AI never</option></select>
        <Button type="submit">Save</Button>
      </form>
    </Card>
  );
}

function TestBox({ onChecked }: { onChecked: () => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ ok: boolean; text: string; extra?: string } | null>(null);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setOut(null);
    try {
      const r = await adminTestReply({ data: { question: q.trim() } });
      setOut(r.ok ? { ok: true, text: r.reply ?? "", extra: `${r.handoff ? "Would hand over to a person. " : ""}Answered with key: ${r.keyLabel}` } : { ok: false, text: r.message ?? "Failed" });
    } catch (err) { setOut({ ok: false, text: err instanceof Error ? err.message : "Test failed" }); }
    setBusy(false);
    onChecked();
  }
  return (
    <Card title="Test the AI" hint="Type a question a customer might ask and see the answer. Nothing is sent to any customer.">
      <form onSubmit={run} className="flex max-w-xl flex-wrap gap-2">
        <Input className="min-w-48 flex-1" maxLength={500} placeholder="Do you have size 38 in heels?" aria-label="Test question" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" disabled={busy || !q.trim()}>{busy ? <Loader2 className="animate-spin" /> : <Bot />} Ask</Button>
      </form>
      {out && <div className={`mt-3 max-w-xl whitespace-pre-wrap border p-3 text-sm ${out.ok ? "border-border bg-secondary/40" : "border-destructive/60 text-destructive"}`}>{out.text}{out.extra && <p className="mt-2 text-xs text-muted-foreground">{out.extra}</p>}</div>}
    </Card>
  );
}
