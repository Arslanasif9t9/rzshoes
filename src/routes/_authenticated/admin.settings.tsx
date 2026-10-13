import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { deliverySettingsQuery } from "@/lib/store-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(deliverySettingsQuery),
  component: SettingsPage,
});

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border border-border bg-card p-5 sm:p-6">
      <h2 className="text-xl text-primary">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function DeliveryForm() {
  const { data } = useSuspenseQuery(deliverySettingsQuery);
  const qc = useQueryClient();
  const [fee, setFee] = useState(String(data.delivery_fee));
  const [free, setFree] = useState(data.free_delivery_threshold == null ? "" : String(data.free_delivery_threshold));
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const feeNum = Number(fee);
    const freeNum = free.trim() === "" ? null : Number(free);
    if (!Number.isInteger(feeNum) || feeNum < 0) { toast.error("Delivery charges 0 ya us se zyada hone chahiye."); return; }
    if (freeNum !== null && (!Number.isInteger(freeNum) || freeNum < 0)) { toast.error("Free delivery amount sahi likhein, ya khali chhor dein."); return; }
    setBusy(true);
    const { error } = await supabase.from("store_settings").update({ delivery_fee: feeNum, free_delivery_threshold: freeNum }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Delivery settings save ho gayin");
    qc.invalidateQueries({ queryKey: ["store-settings"] });
  }

  return (
    <form onSubmit={save} className="grid max-w-md gap-4">
      <div className="space-y-2"><Label htmlFor="fee">Delivery charges (Rs.)</Label><Input id="fee" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} required /></div>
      <div className="space-y-2">
        <Label htmlFor="free">Free delivery is amount ya us se zyada ke order par (Rs.)</Label>
        <Input id="free" inputMode="numeric" placeholder="Khali = free delivery kabhi nahi" value={free} onChange={(e) => setFree(e.target.value)} />
        <p className="text-xs text-muted-foreground">Khali chhorain to har order par delivery charges lagenge.</p>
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
    if (pw.length < 8) { toast.error("Password kam az kam 8 characters ka ho."); return; }
    if (pw !== pw2) { toast.error("Dono passwords match nahi karte."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password badal gaya");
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
    if (!next || next === user.email) { toast.error("Naya email likhein."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ email: next });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Confirmation link email par bhej diya gaya hai. Link kholne ke baad email badlega.");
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
      <p className="text-sm text-muted-foreground">Store aur account ki settings.</p>
      <div className="mt-6 grid gap-6">
        <Section title="Delivery" hint="Customer ke order par yehi charges lagenge."><DeliveryForm /></Section>
        <Section title="Change password"><PasswordForm /></Section>
        <Section title="Change email" hint="Naye email par confirmation link aayega."><EmailForm /></Section>
      </div>
    </div>
  );
}
