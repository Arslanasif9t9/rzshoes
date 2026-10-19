import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone, toDigits, useStore } from "@/lib/store-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/settings")({ component: SettingsPage });

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl text-primary">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ContactForm() {
  const store = useStore();
  const router = useRouter();
  const [number, setNumber] = useState(formatPhone(store.contact_number));
  const [email, setEmail] = useState(store.contact_email);
  const [address, setAddress] = useState(store.store_address);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const digits = toDigits(number);
    if (!/^[0-9]{10,15}$/.test(digits)) { toast.error("Enter a valid phone number, for example 0300 1234567 or +92 300 1234567."); return; }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { toast.error("Enter a valid email address."); return; }
    if (address.trim().length < 5) { toast.error("Enter the store address."); return; }
    setBusy(true);
    const { error } = await supabase.from("store_settings").update({ contact_number: digits, contact_email: email.trim(), store_address: address.trim() }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Store contact saved. The website now shows the new details.");
    setNumber(formatPhone(digits));
    router.invalidate();
  }

  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="space-y-2"><Label htmlFor="num">Phone / WhatsApp number</Label><Input id="num" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} required /><p className="text-xs text-muted-foreground">One number is used for calls and WhatsApp everywhere on the website.</p></div>
      <div className="space-y-2"><Label htmlFor="mail">Email</Label><Input id="mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <div className="space-y-2"><Label htmlFor="addr">Store address</Label><Textarea id="addr" rows={2} maxLength={250} value={address} onChange={(e) => setAddress(e.target.value)} required /></div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save store contact"}</Button>
    </form>
  );
}

function DeliveryForm() {
  const store = useStore();
  const router = useRouter();
  const [fee, setFee] = useState(String(store.delivery_fee));
  const [free, setFree] = useState(store.free_delivery_threshold == null ? "" : String(store.free_delivery_threshold));
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const feeNum = Number(fee);
    const freeNum = free.trim() === "" ? null : Number(free);
    if (!Number.isInteger(feeNum) || feeNum < 0) { toast.error("Delivery charges must be 0 or more."); return; }
    if (freeNum !== null && (!Number.isInteger(freeNum) || freeNum < 0)) { toast.error("Enter a valid free-delivery amount, or leave it empty."); return; }
    setBusy(true);
    const { error } = await supabase.from("store_settings").update({ delivery_fee: feeNum, free_delivery_threshold: freeNum }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Delivery settings saved");
    router.invalidate();
  }

  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="space-y-2"><Label htmlFor="fee">Delivery charges (Rs.)</Label><Input id="fee" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} required /></div>
      <div className="space-y-2">
        <Label htmlFor="free">Free delivery on orders of (Rs.) or more</Label>
        <Input id="free" inputMode="numeric" placeholder="Leave empty for no free delivery" value={free} onChange={(e) => setFree(e.target.value)} />
        <p className="text-xs text-muted-foreground">If left empty, delivery charges apply to every order.</p>
      </div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save delivery settings"}</Button>
    </form>
  );
}

function SiteForm() {
  const store = useStore();
  const router = useRouter();
  const [estimate, setEstimate] = useState(store.delivery_estimate);
  const [on, setOn] = useState(store.announcement_enabled);
  const [text, setText] = useState(store.announcement_text);
  const [fb, setFb] = useState(store.social_facebook);
  const [ig, setIg] = useState(store.social_instagram);
  const [tt, setTt] = useState(store.social_tiktok);
  const [busy, setBusy] = useState(false);
  const url = (v: string) => v.trim() === "" || /^https:\/\/\S+$/.test(v.trim());

  async function save(e: FormEvent) {
    e.preventDefault();
    if (![fb, ig, tt].every(url)) { toast.error("Social links must start with https://"); return; }
    if (on && !text.trim()) { toast.error("Write the announcement text, or switch it off."); return; }
    setBusy(true);
    const { error } = await supabase.from("store_settings").update({
      delivery_estimate: estimate.trim(), announcement_enabled: on, announcement_text: text.trim(),
      social_facebook: fb.trim(), social_instagram: ig.trim(), social_tiktok: tt.trim(),
    }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved. The website now shows the changes.");
    router.invalidate();
  }

  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="space-y-2"><Label htmlFor="est">Delivery time shown to customers</Label><Input id="est" maxLength={80} placeholder="3-5 working days" value={estimate} onChange={(e) => setEstimate(e.target.value)} /><p className="text-xs text-muted-foreground">Shown on product pages, the bag and the order confirmation. Leave empty to hide it.</p></div>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><Label htmlFor="ann">Announcement bar (top of every page)</Label><Switch checked={on} onCheckedChange={setOn} aria-label="Show announcement bar" /></div>
        <Input id="ann" maxLength={160} placeholder="Eid sale: 20% off all heels" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="space-y-2"><Label htmlFor="fb">Facebook page link</Label><Input id="fb" inputMode="url" placeholder="https://facebook.com/yourpage" value={fb} onChange={(e) => setFb(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="ig">Instagram link</Label><Input id="ig" inputMode="url" placeholder="https://instagram.com/yourpage" value={ig} onChange={(e) => setIg(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="tt">TikTok link</Label><Input id="tt" inputMode="url" placeholder="https://tiktok.com/@yourpage" value={tt} onChange={(e) => setTt(e.target.value)} /><p className="text-xs text-muted-foreground">Icons appear in the footer only for the links you fill in.</p></div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save"}</Button>
    </form>
  );
}

function ChatForm() {
  const store = useStore();
  const router = useRouter();
  const [on, setOn] = useState(store.chat_enabled);
  const [greeting, setGreeting] = useState(store.chat_greeting);
  const [away, setAway] = useState(store.chat_away_message);
  const [quick, setQuick] = useState(store.chat_quick_replies);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!greeting.trim() || !away.trim()) { toast.error("Please fill the greeting and the away message."); return; }
    setBusy(true);
    const lines = quick.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 10).join("\n");
    const { error } = await supabase.from("store_settings").update({ chat_enabled: on, chat_greeting: greeting.trim(), chat_away_message: away.trim(), chat_quick_replies: lines }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Saved. The website now shows the changes.");
    router.invalidate();
  }

  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="flex items-center justify-between"><Label htmlFor="chat-on">Show the chat button on the website</Label><Switch id="chat-on" checked={on} onCheckedChange={setOn} aria-label="Chat on" /></div>
      <div className="space-y-2"><Label htmlFor="chat-g">Greeting (first message customers see)</Label><Input id="chat-g" maxLength={200} value={greeting} onChange={(e) => setGreeting(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="chat-a">Message shown while the team has not replied yet</Label><Textarea id="chat-a" rows={3} maxLength={300} value={away} onChange={(e) => setAway(e.target.value)} /><p className="text-xs text-muted-foreground">Good place to write your reply time or working hours.</p></div>
      <div className="space-y-2"><Label htmlFor="chat-q">Quick replies (one per line, up to 10)</Label><Textarea id="chat-q" rows={6} value={quick} onChange={(e) => setQuick(e.target.value)} /><p className="text-xs text-muted-foreground">You pick these with one tap when answering in Admin → Support.</p></div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save"}</Button>
    </form>
  );
}

function PasswordForm() {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { toast.error("Password must be at least 8 characters."); return; }
    if (pw !== pw2) { toast.error("The two passwords do not match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password changed");
    setPw(""); setPw2("");
  }
  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="space-y-2"><Label htmlFor="pw">New password</Label><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
      <div className="space-y-2"><Label htmlFor="pw2">Confirm new password</Label><Input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Change password"}</Button>
    </form>
  );
}

function EmailForm() {
  const { user } = Route.useRouteContext();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    const next = email.trim();
    if (!next || next === user.email) { toast.error("Enter a new email address."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ email: next });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("A confirmation link has been sent to the new email. Your email changes once you open it.");
    setEmail("");
  }
  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <p className="text-sm">Current email: <span className="font-medium text-primary">{user.email}</span></p>
      <div className="space-y-2"><Label htmlFor="email">New email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Change email"}</Button>
    </form>
  );
}

function SettingsPage() {
  return (
    <div>
      <h1 className="text-3xl text-primary">Settings</h1>
      <p className="text-sm text-muted-foreground">Store and account settings.</p>
      <div className="mt-6 grid gap-6">
        <Section title="Store contact" hint="Shown across the website: header, footer, contact page, WhatsApp buttons and call links."><ContactForm /></Section>
        <Section title="Delivery" hint="These charges are applied to every customer order."><DeliveryForm /></Section>
        <Section title="Website extras" hint="Delivery time, announcement bar and social media links."><SiteForm /></Section>
        <Section title="Support chat" hint="Turn the customer chat on or off and edit its texts. Answer chats in Admin → Support."><ChatForm /></Section>
        <Section title="Change password"><PasswordForm /></Section>
        <Section title="Change email" hint="A confirmation link is sent to the new email address."><EmailForm /></Section>
      </div>
    </div>
  );
}
