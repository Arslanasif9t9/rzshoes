import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SiteLayout } from "@/components/storefront";
import { OrderDetails, OrderHeader, type TrackedOrder } from "@/components/order-details";
import { CancelOrderButton } from "@/components/cancel-order";
import { readRecentOrders } from "@/lib/last-order";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/track")({
  validateSearch: (s: Record<string, unknown>): { number?: string | undefined } => ({ number: typeof s["number"] === "string" ? s["number"] : undefined }),
  head: () => ({ meta: [{ title: "Track Your Order — R.Z Shoes" }, { name: "description", content: "Check the status of your R.Z Shoes order with your order number and phone number." }, { name: "robots", content: "noindex" }] }),
  component: TrackPage,
});

function TrackPage() {
  const { number: initial } = Route.useSearch();
  const [number, setNumber] = useState(initial ?? "");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [recent, setRecent] = useState<{ number: string; phone: string }[]>([]);
  useEffect(() => { setRecent(readRecentOrders()); }, []);

  async function lookup(n: string, p: string) {
    setBusy(true); setOrder(null); setNotFound(false);
    const { data, error } = await supabase.rpc("track_order", { _number: n.trim(), _phone: p.trim() });
    setBusy(false);
    if (error) { toast.error("Something went wrong. Please try again."); return; }
    if (!data) { setNotFound(true); return; }
    setOrder(data as unknown as TrackedOrder);
  }
  function submit(e: FormEvent) { e.preventDefault(); void lookup(number, phone); }

  return <SiteLayout>
    <div className="section-shell max-w-3xl py-12">
      <h1 className="text-4xl text-primary">Track Your Order</h1>
      <p className="mt-2 text-sm text-muted-foreground">Enter your order number and the phone number you used when ordering. Signed in? Your orders are in <Link to="/account/orders" className="text-primary underline">My Account</Link>.</p>
      {recent.length > 0 && (
        <div className="mt-5"><p className="text-xs text-muted-foreground">Your recent orders on this device</p>
          <div className="mt-2 flex flex-wrap gap-2">{recent.map((o) => <button key={o.number} type="button" className="border border-border px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground" onClick={() => { setNumber(o.number); setPhone(o.phone); void lookup(o.number, o.phone); }}>{o.number}</button>)}</div>
        </div>
      )}
      <form onSubmit={submit} className="mt-6 grid gap-4 border border-border bg-card p-5 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="number">Order number</Label><Input id="number" placeholder="RZ1001" value={number} onChange={(e) => setNumber(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="phone">Phone number</Label><Input id="phone" type="tel" inputMode="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} required /></div>
        <Button type="submit" disabled={busy} className="h-11 rounded-none text-xs sm:col-span-2">{busy ? "CHECKING…" : "TRACK ORDER"}</Button>
      </form>
      {notFound && <p className="mt-6 border border-destructive/50 p-4 text-sm text-destructive">We could not find an order with those details. Please check the order number and phone number.</p>}
      {order && <div className="mt-8 border border-border bg-card p-5"><OrderHeader order={order} /><div className="mt-6 border-t border-border pt-6"><OrderDetails order={order} /></div>
        {order.status === "pending" && <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="text-xs text-muted-foreground">Changed your mind? You can cancel until we confirm the order.</p><CancelOrderButton number={order.order_number} phone={phone} onDone={() => void lookup(order.order_number, phone)} /></div>}
      </div>}
    </div>
  </SiteLayout>;
}
