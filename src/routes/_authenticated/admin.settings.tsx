import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone, toDigits, useStore } from "@/lib/store-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
        <Section title="Change password"><PasswordForm /></Section>
        <Section title="Change email" hint="A confirmation link is sent to the new email address."><EmailForm /></Section>
      </div>
    </div>
  );
}
