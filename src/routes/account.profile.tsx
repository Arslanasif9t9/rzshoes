import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { customerQuery, saveProfile, type Profile } from "@/lib/customer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/account/profile")({ component: ProfileTab });

function ProfileForm({ userId, initial }: { userId: string; initial: Profile }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Profile) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault();
    if (form.phone.trim() && !/^\+?[0-9 -]{10,15}$/.test(form.phone.trim())) { toast.error("Please enter a valid phone number, for example 0300 1234567."); return; }
    setBusy(true);
    const { error } = await saveProfile(userId, { full_name: form.full_name.trim(), phone: form.phone.trim(), city: form.city.trim(), address: form.address.trim() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Details saved");
    void qc.invalidateQueries({ queryKey: ["customer"] });
  }
  return (
    <form onSubmit={save} className="grid gap-4 border border-border bg-card p-5 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="full_name">Full name</Label><Input id="full_name" autoComplete="name" maxLength={100} value={form.full_name} onChange={set("full_name")} /></div>
      <div className="space-y-2"><Label htmlFor="phone">Phone number</Label><Input id="phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} /></div>
      <div className="space-y-2"><Label htmlFor="city">City</Label><Input id="city" autoComplete="address-level2" maxLength={80} value={form.city} onChange={set("city")} /></div>
      <div className="space-y-2 sm:col-span-2"><Label htmlFor="address">Delivery address</Label><Textarea id="address" autoComplete="street-address" maxLength={400} rows={3} value={form.address} onChange={set("address")} /></div>
      <Button type="submit" disabled={busy} className="w-fit rounded-none text-xs">{busy ? "SAVING…" : "SAVE DETAILS"}</Button>
    </form>
  );
}

function PasswordForm() {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) { toast.error("Use at least 8 characters."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setPw("");
    toast.success("Password changed");
  }
  return (
    <form onSubmit={save} className="grid gap-4 border border-border bg-card p-5 sm:grid-cols-[1fr_auto] sm:items-end">
      <div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" /></div>
      <Button type="submit" disabled={busy || !pw} className="h-10 rounded-none text-xs">{busy ? "SAVING…" : "CHANGE PASSWORD"}</Button>
    </form>
  );
}

function ProfileTab() {
  const { userId, email } = Route.useRouteContext();
  const customer = useQuery(customerQuery);
  return (
    <div className="grid gap-8">
      <section>
        <h2 className="text-2xl text-primary">My details</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Saved details fill in automatically at checkout.</p>
        {customer.data?.profile ? <ProfileForm key={userId} userId={userId} initial={customer.data.profile} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
      </section>
      <section>
        <h2 className="text-2xl text-primary">Sign-in</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Your e-mail: <b className="text-foreground">{email}</b></p>
        <PasswordForm />
      </section>
    </div>
  );
}
