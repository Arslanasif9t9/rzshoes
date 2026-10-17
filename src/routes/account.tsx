import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { customerOrdersQuery, customerQuery, saveProfile, type Profile } from "@/lib/customer";
import type { OrderWithItems } from "@/lib/admin-orders";
import { SiteLayout } from "@/components/storefront";
import { OrderDetails, OrderHeader, type TrackedOrder } from "@/components/order-details";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/account")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
    return { userId: data.session.user.id, email: data.session.user.email ?? "" };
  },
  head: () => ({ meta: [{ title: "My Account — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: AccountPage,
});

const toTracked = (o: OrderWithItems): TrackedOrder => ({ ...o, items: o.order_items, history: o.order_status_history });

function ProfileForm({ userId, initial }: { userId: string; initial: Profile }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Profile) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await saveProfile(userId, { full_name: form.full_name.trim(), phone: form.phone.trim(), city: form.city.trim(), address: form.address.trim() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Details saved");
    qc.invalidateQueries({ queryKey: ["customer"] });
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

function AccountPage() {
  const { userId, email } = Route.useRouteContext();
  const navigate = useNavigate();
  const customer = useQuery(customerQuery);
  const orders = useQuery(customerOrdersQuery(userId));
  const [open, setOpen] = useState<string | null>(null);

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  }

  return <SiteLayout>
    <div className="section-shell max-w-4xl py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-4xl text-primary">My Account</h1><p className="mt-1 text-sm text-muted-foreground">{email}</p></div>
        <Button variant="outline" className="rounded-none text-xs" onClick={signOut}>SIGN OUT</Button>
      </div>

      <h2 className="mt-10 text-2xl text-primary">My orders</h2>
      <div className="mt-4 divide-y divide-border border border-border bg-card">
        {orders.isLoading && <p className="p-6 text-sm text-muted-foreground">Loading your orders…</p>}
        {orders.isError && <p className="p-6 text-sm text-destructive">We could not load your orders. Please refresh the page.</p>}
        {orders.data?.length === 0 && <div className="p-6 text-sm text-muted-foreground"><p>You have no orders on this account yet.</p><p className="mt-1">Placed an order without signing in? Use <Link to="/track" className="text-primary underline">Track Your Order</Link>.</p></div>}
        {orders.data?.map((o) => (
          <div key={o.id} className="p-4">
            <button type="button" className="w-full text-left" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}><OrderHeader order={toTracked(o)} /></button>
            {open === o.id && <div className="mt-5 border-t border-border pt-5"><OrderDetails order={toTracked(o)} /></div>}
          </div>
        ))}
      </div>

      <h2 className="mt-10 text-2xl text-primary">My details</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">Saved details fill in automatically at checkout.</p>
      {customer.data?.profile ? <ProfileForm key={userId} userId={userId} initial={customer.data.profile} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
    </div>
  </SiteLayout>;
}
