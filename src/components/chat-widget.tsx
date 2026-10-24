import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Bot, Check, CheckCheck, ImagePlus, Loader2, MessageSquare, Send, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { customerQuery } from "@/lib/customer";
import { useStore } from "@/lib/store-settings";
import {
  adoptChat, askAi, chatQuery, requestHuman, closeChat, forgetChat, initChat, myChatsQuery, openChat, photoUrl, readWho, sendChatMessage, startChat, timeLabel, TOPICS, uploadPhoto, useChatUi,
  type ChatData, type ChatMessage,
} from "@/lib/support";
import { ChatImage, PendingPhoto } from "@/components/chat-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const HIDDEN_ON = ["/admin", "/auth", "/login", "/reset-password"];

/** Round chat button (left of WhatsApp) + the chat window. */
export function ChatWidget() {
  const store = useStore();
  const ui = useChatUi();
  const qc = useQueryClient();
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => { initChat(); }, []);
  const customer = useQuery(customerQuery);
  const mine = useQuery(myChatsQuery(customer.data?.userId ?? null));
  // A signed-in customer on a new device picks up their latest chat automatically.
  useEffect(() => {
    const first = mine.data?.[0];
    if (ui.ready && !ui.stored && first) adoptChat(first.id);
  }, [mine.data, ui.ready, ui.stored]);

  const peek = useQuery({ ...chatQuery(ui.stored, false), refetchInterval: ui.open ? false : 20_000, enabled: !!ui.stored && !ui.open && store.chat_enabled });
  const unread = !ui.open ? (peek.data?.unread ?? 0) : 0;
  useEffect(() => {
    if (peek.isSuccess && peek.data === null && ui.stored) forgetChat();
  }, [peek.isSuccess, peek.data, ui.stored]);
  useEffect(() => { if (ui.open) void qc.invalidateQueries({ queryKey: ["support", "mine"] }); }, [ui.open, qc]);

  if (!store.chat_enabled || HIDDEN_ON.some((p) => path.startsWith(p))) return null;
  return (
    <>
      {!ui.open && (
        <button type="button" aria-label="Chat with R.Z Shoes support" onClick={() => openChat()} className="fixed bottom-5 right-[5.5rem] z-50 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-2xl">
          <MessageSquare />
          {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-5 text-white">{unread}</span>}
        </button>
      )}
      {ui.open && <ChatWindow />}
    </>
  );
}

function ChatWindow() {
  const ui = useChatUi();
  const store = useStore();
  const stored = ui.stored;
  const [fastUntil, setFastUntil] = useState(0);
  const chat = useQuery({ ...chatQuery(stored, true), refetchInterval: () => (Date.now() < fastUntil ? 1500 : 4000) });
  const qc = useQueryClient();
  useEffect(() => {
    if (chat.isSuccess && chat.data === null && stored) forgetChat();
  }, [chat.isSuccess, chat.data, stored]);
  const data = chat.data ?? null;
  return (
    <div role="dialog" aria-label="Support chat" className="fixed inset-0 z-[60] flex flex-col bg-background sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[34rem] sm:max-h-[80vh] sm:w-[23rem] sm:border sm:border-border sm:shadow-2xl">
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
        <div className="grid size-9 place-items-center rounded-full bg-primary-foreground/15"><MessageSquare className="size-4" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight">R.Z Shoes Support</p>
          <p className="truncate text-[11px] opacity-80">{data?.product_name ? `About: ${data.product_name}` : data?.order_number ? `About order ${data.order_number}` : "We reply as soon as we can"}</p>
        </div>
        <button type="button" aria-label="Close chat" onClick={closeChat} className="grid size-8 place-items-center rounded-full hover:bg-black/15"><X className="size-4" /></button>
      </header>
      {stored && !data && chat.isLoading ? <div className="grid flex-1 place-items-center"><Loader2 className="size-5 animate-spin text-primary" /></div>
        : stored && data ? <Conversation data={data} greeting={store.chat_greeting} away={store.chat_away_message} onSent={() => { setFastUntil(Date.now() + 25_000); setTimeout(() => void qc.invalidateQueries({ queryKey: ["support", "chat"] }), 700); void qc.invalidateQueries({ queryKey: ["support", "chat"] }); }} />
        : <StartForm greeting={store.chat_greeting} />}
    </div>
  );
}

function StartForm({ greeting }: { greeting: string }) {
  const ui = useChatUi();
  const customer = useQuery(customerQuery);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState("");
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [ctx, setCtx] = useState(ui.context);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setCtx(ui.context); }, [ui.context]);
  useEffect(() => {
    const who = readWho();
    const p = customer.data?.profile;
    setName((n) => n || p?.full_name || who?.name || "");
    setPhone((x) => x || p?.phone || who?.phone || "");
  }, [customer.data]);
  useEffect(() => {
    if (ctx?.topic) setTopic(ctx.topic);
    else if (ctx?.orderNumber) setTopic("My order");
    else if (ctx?.productName) setTopic("Product question");
  }, [ctx]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setUp(true);
    setPreview(URL.createObjectURL(f));
    try { setPhoto(await uploadPhoto(f)); } catch (e) { setPreview(""); toast.error(e instanceof Error ? e.message : "Upload failed"); }
    setUp(false);
    if (file.current) file.current.value = "";
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await startChat({ name: name.trim(), phone: phone.trim(), body: body.trim(), image: photo, context: ctx, topic }); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Could not start the chat"); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col overflow-y-auto p-4">
      <div className="rounded-lg rounded-tl-none bg-secondary p-3 text-sm">{greeting}</div>
      {ctx?.productName || ctx?.orderNumber ? (
        <p className="mt-3 flex items-center justify-between gap-2 border border-border px-3 py-2 text-xs"><span className="min-w-0 truncate">{ctx.productName ? `About: ${ctx.productName}` : `About order ${ctx.orderNumber}`}</span><button type="button" aria-label="Remove" onClick={() => setCtx(null)}><X className="size-3.5" /></button></p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {TOPICS.map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${topic === t ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-primary"}`}>{t}</button>)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Input required minLength={2} maxLength={80} placeholder="Your name" aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input required inputMode="tel" maxLength={30} placeholder="Phone number" aria-label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <Textarea className="mt-2" rows={4} maxLength={2000} placeholder="Write your message" aria-label="Message" value={body} onChange={(e) => setBody(e.target.value)} />
      {preview && <div className="mt-2"><PendingPhoto preview={preview} uploading={up} onRemove={() => { setPhoto(""); setPreview(""); }} /></div>}
      <div className="mt-3 flex items-center gap-2">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button type="button" variant="outline" size="sm" disabled={up} onClick={() => file.current?.click()}>{up ? <Loader2 className="animate-spin" /> : <ImagePlus />} Photo</Button>
        <Button type="submit" className="ml-auto" disabled={busy || up || (!body.trim() && !photo)}>{busy ? "Sending…" : "START CHAT"}</Button>
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">We use your name and phone only to answer you. No account is needed.</p>
    </form>
  );
}

function Tick({ m, seenAt }: { m: ChatMessage; seenAt: string | null }) {
  const seen = !!seenAt && new Date(seenAt) >= new Date(m.created_at);
  return seen ? <CheckCheck className="size-3.5 text-sky-300" aria-label="Seen" /> : <Check className="size-3.5 opacity-70" aria-label="Sent" />;
}

function Conversation({ data, greeting, away, onSent }: { data: ChatData; greeting: string; away: string; onSent: () => void }) {
  const ui = useChatUi();
  const stored = ui.stored!;
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const last = data.messages[data.messages.length - 1]?.id;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [last]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 4000); return () => clearInterval(t); }, []);
  const lastMsg = data.messages[data.messages.length - 1];
  // Nobody has answered yet: show the calm "our team will reply" note after a short wait (never an error).
  const waiting = !!lastMsg && lastMsg.sender === "customer" && !data.ai_typing && now - new Date(lastMsg.created_at).getTime() > 12_000;
  const lastAi = [...data.messages].reverse().find((m) => m.sender !== "customer");
  const canAskPerson = !data.needs_human && !data.blocked && lastAi?.sender === "ai" && lastMsg?.sender === "ai";
  // Slow-reply mode: the AI steps in only after the team had a few minutes, so the open window re-checks now and then (max 10 times).
  const tries = useRef(0);
  const unanswered = lastMsg?.sender === "customer" && !data.ai_typing && !data.blocked;
  useEffect(() => {
    if (!unanswered) { tries.current = 0; return; }
    const t = setInterval(() => { if (tries.current < 10) { tries.current += 1; askAi(stored); } }, 30_000);
    return () => clearInterval(t);
  }, [unanswered, stored]);
  const [asking, setAsking] = useState(false);
  async function askPerson() {
    setAsking(true);
    try { await requestHuman(stored); onSent(); } catch (err) { toast.error(err instanceof Error ? err.message : "Could not send your request"); }
    setAsking(false);
  }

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
    try {
      await sendChatMessage(stored, text.trim(), photo);
      setText(""); setPhoto(""); setPreview("");
      onSent();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not send"); }
    setBusy(false);
  }
  return (
    <>
      <div className="flex-1 space-y-2 overflow-y-auto bg-secondary/40 p-4">
        <div className="max-w-[85%] rounded-lg rounded-tl-none bg-card p-3 text-sm shadow-sm">{greeting}</div>
        {data.messages.map((m) => {
          const mine = m.sender === "customer";
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-lg p-2.5 text-sm shadow-sm ${mine ? "rounded-tr-none bg-primary text-primary-foreground" : "rounded-tl-none bg-card"}`}>
                {!mine && <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-primary">{m.sender === "ai" ? <><Bot className="size-3" /> R.Z Assistant · AI</> : <><UserRound className="size-3" /> R.Z Shoes team</>}</p>}
                {m.image_path && <ChatImage src={photoUrl(m.image_path)} alt="Sent photo" />}
                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "opacity-80" : "text-muted-foreground"}`}>{timeLabel(m.created_at)}{mine && <Tick m={m} seenAt={data.admin_read_at} />}</p>
              </div>
            </div>
          );
        })}
        {data.ai_typing && <div className="flex justify-start" aria-label="The assistant is typing"><div className="flex items-center gap-1 rounded-lg rounded-tl-none bg-card px-3 py-3 shadow-sm">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${i * 150}ms` }} />)}</div></div>}
        {canAskPerson && <button type="button" disabled={asking} onClick={askPerson} className="ml-1 text-[11px] font-semibold text-primary underline disabled:opacity-60">{asking ? "Asking…" : "Talk to a person"}</button>}
        {data.needs_human && <p className="mx-auto max-w-[90%] rounded-lg bg-card/80 p-2 text-center text-[11px] text-muted-foreground">Our team has been asked to reply. They will answer as soon as possible.</p>}
        {waiting && !data.needs_human && <p className="mx-auto max-w-[90%] rounded-lg bg-card/80 p-2 text-center text-[11px] text-muted-foreground">{away}</p>}
        <div ref={end} />
      </div>
      {data.status === "closed" && !data.blocked && <p className="border-t border-border bg-card px-3 py-2 text-center text-[11px] text-muted-foreground">This chat was closed by our team. Send a message to open it again.</p>}
      {data.blocked ? <p className="border-t border-border bg-card px-3 py-4 text-center text-xs text-muted-foreground">You can no longer send messages in this chat. Please call or WhatsApp us if you need help.</p> : <form onSubmit={send} className="border-t border-border bg-card p-2">
        {preview && <PendingPhoto preview={preview} uploading={up} onRemove={() => { setPhoto(""); setPreview(""); }} />}
        <div className="flex items-end gap-2">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="ghost" size="icon" aria-label="Attach photo" disabled={up} onClick={() => file.current?.click()}>{up ? <Loader2 className="animate-spin" /> : <ImagePlus />}</Button>
          <Textarea rows={1} maxLength={2000} placeholder="Type a message" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} className="min-h-10 flex-1 resize-none" />
          <Button type="submit" size="icon" aria-label="Send" disabled={busy || up || (!text.trim() && !photo)}><Send /></Button>
        </div>
      </form>}
    </>
  );
}
