import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Ban, Bot, Check, CheckCheck, ImagePlus, Loader2, MessageCircle, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminChatsQuery, aiAlertQuery, aiRulesQuery, chatMessagesQuery, type AdminChat } from "@/lib/admin-support";
import { AdminAi } from "@/components/admin-ai";
import { photoUrl, timeLabel, uploadPhoto } from "@/lib/support";
import { toDigits, useStore, waUrl } from "@/lib/store-settings";
import { ChatImage, PendingPhoto } from "@/components/chat-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/support")({ component: Support });

type Filter = "all" | "needs you" | "unread" | "open" | "closed";

function Support() {
  const qc = useQueryClient();
  const chats = useQuery(adminChatsQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<"chats" | "ai">("chats");
  const alert = useQuery(aiAlertQuery).data;
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (chats.data ?? []).filter((c) =>
      (filter === "all" || (filter === "needs you" ? c.needs_human : filter === "unread" ? c.unread_admin > 0 : c.status === filter)) &&
      (!k || `${c.customer_name} ${c.phone} ${c.product_name} ${c.order_number}`.toLowerCase().includes(k)));
  }, [chats.data, filter, q]);
  const current = (chats.data ?? []).find((c) => c.id === sel) ?? null;
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin", "chats"] }); void qc.invalidateQueries({ queryKey: ["admin", "chats-unread"] }); };

  return (
    <div>
      <h1 className="text-3xl text-primary">Support</h1>
      <p className="text-sm text-muted-foreground">Customer chats from the website. New messages appear here by themselves.</p>
      {alert?.down && <button type="button" onClick={() => setTab("ai")} className="mt-4 flex w-full items-center gap-2 border-2 border-destructive bg-destructive/10 p-3 text-left text-sm font-semibold text-destructive"><AlertTriangle className="size-5 shrink-0" /> AI auto-reply is NOT working. Customers are told our team will reply, so please answer chats yourself. Tap to see why.</button>}
      <div className="mt-4 flex gap-2">
        <button type="button" aria-pressed={tab === "chats"} onClick={() => setTab("chats")} className={`border px-4 py-2 text-xs font-semibold ${tab === "chats" ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>CHATS{!!alert?.needsHuman && <span className="ml-1.5 rounded-full bg-destructive px-1.5 text-[10px] leading-4 text-white">{alert.needsHuman} need you</span>}</button>
        <button type="button" aria-pressed={tab === "ai"} onClick={() => setTab("ai")} className={`inline-flex items-center gap-1.5 border px-4 py-2 text-xs font-semibold ${tab === "ai" ? "border-primary text-primary" : "border-border text-muted-foreground"}`}><Bot className="size-4" /> AI AUTO-REPLY{alert?.down ? <span className="size-2 rounded-full bg-destructive" /> : alert?.enabled ? <span className="size-2 rounded-full bg-green-600" /> : null}</button>
      </div>
      {tab === "ai" ? <div className="mt-6"><AdminAi /></div> : <div className="mt-6 grid gap-4 md:grid-cols-[20rem_1fr]">
        <div className={`${current ? "hidden md:block" : ""}`}>
          <div className="flex flex-wrap gap-2">
            {(["all", "needs you", "unread", "open", "closed"] as const).map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`border px-3 py-1.5 text-xs font-semibold capitalize ${filter === f ? "border-primary text-primary" : "border-border text-muted-foreground hover:text-primary"}`}>{f}</button>)}
          </div>
          <div className="relative mt-3"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Name, phone, product or order" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <ul className="mt-3 max-h-[65vh] divide-y divide-border overflow-y-auto border border-border bg-card">
            {chats.isLoading && <li className="p-6 text-center text-sm text-muted-foreground">Loading…</li>}
            {chats.isSuccess && list.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No chats here.</li>}
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setSel(c.id)} className={`flex w-full items-start gap-3 p-3 text-left hover:bg-secondary/50 ${sel === c.id ? "bg-secondary" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.customer_name}{c.needs_human && <span className="ml-2 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">NEEDS YOU</span>}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.product_name ? `About: ${c.product_name}` : c.order_number ? `Order ${c.order_number}` : c.topic || c.phone}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{timeLabel(c.last_message_at)} · {c.status === "closed" ? "Closed" : c.last_sender === "customer" ? "Needs reply" : c.last_sender === "ai" ? "AI replied" : "Replied"}</p>
                  </div>
                  {c.unread_admin > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{c.unread_admin}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={`${current ? "" : "hidden md:block"}`}>
          {current ? <Conversation key={current.id} chat={current} onBack={() => setSel(null)} onChanged={refresh} /> : <p className="border border-border bg-card p-10 text-center text-sm text-muted-foreground">Choose a chat on the left.</p>}
        </div>
      </div>}
    </div>
  );
}

function Conversation({ chat, onBack, onChanged }: { chat: AdminChat; onBack: () => void; onChanged: () => void }) {
  const store = useStore();
  const qc = useQueryClient();
  const msgs = useQuery(chatMessagesQuery(chat.id));
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const quick = store.chat_quick_replies.split("\n").map((l) => l.trim()).filter(Boolean);
  const count = msgs.data?.length ?? 0;

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count]);
  // Opening a chat (or a new customer message arriving while it is open) marks it as read.
  useEffect(() => {
    if (chat.unread_admin > 0) {
      void supabase.from("support_chats").update({ unread_admin: 0, admin_read_at: new Date().toISOString() }).eq("id", chat.id).then(onChanged);
    }
  }, [chat.unread_admin, chat.id, onChanged]);
  useEffect(() => {
    // First open: record "seen" even when nothing was unread.
    void supabase.from("support_chats").update({ admin_read_at: new Date().toISOString() }).eq("id", chat.id);
  }, [chat.id]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setUp(true);
    setPreview(URL.createObjectURL(f));
    try { setPhoto(await uploadPhoto(f)); } catch (e) { setPreview(""); toast.error(e instanceof Error ? e.message : "Upload failed"); }
    setUp(false);
    if (file.current) file.current.value = "";
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() && !photo) return;
    setBusy(true);
    const { error } = await supabase.from("support_messages").insert({ chat_id: chat.id, sender: "admin", body: text.trim(), image_path: photo });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setText(""); setPhoto(""); setPreview("");
    void qc.invalidateQueries({ queryKey: ["admin", "chat-messages", chat.id] });
    onChanged();
  }
  async function setBlocked(blocked: boolean) {
    const q = supabase.from("support_chats").update(blocked ? { blocked, status: "closed" } : { blocked });
    const { error } = await (chat.phone_digits ? q.eq("phone_digits", chat.phone_digits) : q.eq("id", chat.id));
    if (error) { toast.error(error.message); return; }
    toast.success(blocked ? "Customer blocked" : "Customer unblocked");
    onChanged();
  }
  async function setStatus(status: "open" | "closed") {
    const { error } = await supabase.from("support_chats").update({ status }).eq("id", chat.id);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "closed" ? "Marked as done" : "Chat reopened");
    onChanged();
  }
  const rules = useQuery(aiRulesQuery);
  const rule = (rules.data ?? []).find((r) => r.phone_digits === chat.phone_digits)?.mode ?? "";
  const paused = !!chat.ai_paused_until && new Date(chat.ai_paused_until).getTime() > Date.now();
  async function setAiMode(mode: string) {
    const { error } = await supabase.from("support_chats").update({ ai_mode: mode }).eq("id", chat.id);
    if (error) { toast.error(error.message); return; }
    toast.success(mode === "on" ? "AI is ON for this chat" : mode === "off" ? "AI is OFF for this chat" : "AI follows the general rules for this chat");
    onChanged();
  }
  async function setPhoneRule(mode: string) {
    if (!chat.phone_digits) return;
    const { error } = mode ? await supabase.from("ai_phone_rules").upsert({ phone_digits: chat.phone_digits, mode }, { onConflict: "phone_digits" }) : await supabase.from("ai_phone_rules").delete().eq("phone_digits", chat.phone_digits);
    if (error) { toast.error(error.message); return; }
    toast.success(mode === "on" ? "AI is always ON for this customer" : mode === "off" ? "AI is never used for this customer" : "Customer rule removed");
    void qc.invalidateQueries({ queryKey: ["admin", "ai-rules"] });
  }
  async function resumeAi() {
    const { error } = await supabase.from("support_chats").update({ ai_paused_until: null, needs_human: false, ai_replies: 0 }).eq("id", chat.id);
    if (error) { toast.error(error.message); return; }
    toast.success("AI will answer the next customer message");
    onChanged();
  }
  const ping = waUrl(toDigits(chat.phone), `Assalam o Alaikum ${chat.customer_name}, we have replied to your message in the R.Z Shoes website chat. Please open the chat button on rzshoes.lovable.app to read it.`);

  return (
    <div className="flex h-[70vh] flex-col border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Back to chats" onClick={onBack}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{chat.customer_name} <span className="text-xs font-normal text-muted-foreground">{chat.phone} · {chat.user_id ? "Signed-in customer" : "Guest"}</span>{chat.blocked && <span className="ml-2 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">BLOCKED</span>}</p>
          <p className="truncate text-xs text-muted-foreground">{[chat.topic, chat.product_name && `Product: ${chat.product_name} (${chat.product_sku})`, chat.order_number && `Order: ${chat.order_number}`].filter(Boolean).join(" · ") || "No topic"}</p>
        </div>
        <Button asChild size="sm" variant="outline"><a href={ping} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp ping</a></Button>
        {chat.status === "open" ? <Button size="sm" variant="outline" onClick={() => setStatus("closed")}><Check /> Done</Button> : <Button size="sm" variant="outline" onClick={() => setStatus("open")}>Reopen</Button>}
        {chat.blocked ? <Button size="sm" variant="outline" onClick={() => setBlocked(false)}>Unblock</Button> : <Button size="sm" variant="outline" className="text-destructive" onClick={() => { if (window.confirm(`Block ${chat.customer_name} (${chat.phone})? They will not be able to send any more messages.`)) void setBlocked(true); }}><Ban /> Block</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-secondary/30 px-3 py-2 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-primary"><Bot className="size-4" /> AI</span>
        <label className="inline-flex items-center gap-1.5">This chat <select aria-label="AI for this chat" className="h-7 border border-input bg-background px-1" value={chat.ai_mode} onChange={(e) => setAiMode(e.target.value)}><option value="auto">Follow rules</option><option value="on">Always on</option><option value="off">Off</option></select></label>
        <label className="inline-flex items-center gap-1.5">This customer <select aria-label="AI for this customer" className="h-7 border border-input bg-background px-1" value={rule} onChange={(e) => setPhoneRule(e.target.value)}><option value="">Follow rules</option><option value="on">Always on</option><option value="off">Never</option></select></label>
        {chat.needs_human && <span className="rounded bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">NEEDS YOU: reply below</span>}
        {(paused || chat.needs_human) && <Button type="button" size="sm" variant="outline" className="h-7" onClick={resumeAi}>Resume AI</Button>}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto bg-secondary/40 p-4">
        {msgs.isLoading && <Loader2 className="mx-auto size-5 animate-spin text-primary" />}
        {(msgs.data ?? []).map((m) => {
          const mine = m.sender !== "customer";
          const ai = m.sender === "ai";
          const seen = !!chat.customer_read_at && new Date(chat.customer_read_at) >= new Date(m.created_at);
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-lg p-2.5 text-sm shadow-sm ${mine ? (ai ? "rounded-tr-none border border-primary/40 bg-card text-foreground" : "rounded-tr-none bg-primary text-primary-foreground") : "rounded-tl-none bg-card"}`}>
                {ai && <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-primary"><Bot className="size-3" /> AI assistant</p>}
                {m.image_path && <ChatImage src={photoUrl(m.image_path)} alt="Chat photo" />}
                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "opacity-80" : "text-muted-foreground"}`}>{timeLabel(m.created_at)}{mine && (seen ? <CheckCheck className="size-3.5 text-sky-300" aria-label="Seen" /> : <Check className="size-3.5 opacity-70" aria-label="Sent" />)}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="border-t border-border p-3">
        {quick.length > 0 && <div className="mb-2 flex gap-2 overflow-x-auto pb-1">{quick.map((r) => <button key={r} type="button" onClick={() => setText(r)} className="shrink-0 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-primary">{r.length > 38 ? `${r.slice(0, 36)}…` : r}</button>)}</div>}
        {preview && <PendingPhoto preview={preview} uploading={up} onRemove={() => { setPhoto(""); setPreview(""); }} />}
        <div className="flex items-end gap-2">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="ghost" size="icon" aria-label="Attach photo" disabled={up} onClick={() => file.current?.click()}>{up ? <Loader2 className="animate-spin" /> : <ImagePlus />}</Button>
          <Textarea rows={2} maxLength={2000} placeholder="Write a reply" aria-label="Reply" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} className="flex-1 resize-none" />
          <Button type="submit" size="icon" aria-label="Send reply" disabled={busy || up || (!text.trim() && !photo)}><Send /></Button>
        </div>
      </form>
    </div>
  );
}
