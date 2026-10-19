import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { claimOrder, customerOrdersQuery } from "@/lib/customer";
import { fetchProducts } from "@/lib/products";
import { addProductToBag } from "@/lib/bag-ui";
import type { OrderWithItems } from "@/lib/admin-orders";
import { CancelOrderButton } from "@/components/cancel-order";
import { OrderDetails, OrderHeader, toTracked } from "@/components/order-details";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/account/orders")({ component: OrdersTab });

const FILTERS = [["all", "All"], ["active", "In progress"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]] as const;
type Filter = (typeof FILTERS)[number][0];
const match = (o: OrderWithItems, f: Filter) => f === "all" || (f === "active" ? ["pending", "confirmed", "shipped"].includes(o.status) : o.status === f);

function OrdersTab() {
  const { userId } = Route.useRouteContext();
  const qc = useQueryClient();
  const orders = useQuery(customerOrdersQuery(userId));
  const products = useQuery({ queryKey: ["products", "published"], queryFn: fetchProducts });
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (orders.data ?? []).filter((o) => match(o, filter));
  const refresh = () => qc.invalidateQueries({ queryKey: ["customer"] });

  function buyAgain(o: OrderWithItems) {
    let added = 0;
    for (const i of o.order_items) {
      const p = products.data?.find((x) => x.id === i.sku);
      if (p && addProductToBag(p, { size: i.size, quantity: i.quantity })) added += 1;
    }
    if (added === 0) toast.error("Sorry, none of these pairs are available right now.");
  }
  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await claimOrder(number, phone);
    setBusy(false);
    if (!ok) { toast.error("We could not find that order, or it already belongs to another account."); return; }
    toast.success("Order added to your account.");
    setNumber(""); setPhone("");
    void refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`border px-3 py-1.5 text-xs font-semibold ${filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-primary"}`}>{label}</button>)}
      </div>
      <div className="mt-4 divide-y divide-border border border-border bg-card">
        {orders.isLoading && <p className="p-6 text-sm text-muted-foreground">Loading your orders…</p>}
        {orders.isError && <p className="p-6 text-sm text-destructive">We could not load your orders. Please refresh the page.</p>}
        {orders.data && list.length === 0 && <p className="p-6 text-sm text-muted-foreground">{orders.data.length === 0 ? "You have no orders on this account yet." : "No orders in this view."}</p>}
        {list.map((o) => (
          <div key={o.id} className="p-4">
            <button type="button" className="w-full text-left" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}><OrderHeader order={toTracked(o)} /></button>
            {open === o.id && (
              <div className="mt-5 border-t border-border pt-5">
                <OrderDetails order={toTracked(o)} />
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
                  <Button size="sm" variant="outline" className="rounded-none text-xs" onClick={() => buyAgain(o)}>BUY AGAIN</Button>
                  {o.status === "pending" && <CancelOrderButton number={o.order_number} onDone={() => void refresh()} />}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={add} className="mt-10 grid gap-4 border border-border bg-card p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="sm:col-span-3"><h3 className="text-lg text-primary">Add an older order</h3><p className="text-xs text-muted-foreground">Ordered before without signing in? Enter the order number and the phone number you used, and it joins your account.</p></div>
        <div className="space-y-2"><Label htmlFor="old-number">Order number</Label><Input id="old-number" placeholder="RZ1001" value={number} onChange={(e) => setNumber(e.target.value)} required /></div>
        <div className="space-y-2"><Label htmlFor="old-phone">Phone number</Label><Input id="old-phone" type="tel" inputMode="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} required /></div>
        <Button type="submit" disabled={busy} className="h-10 rounded-none text-xs">{busy ? "ADDING…" : "ADD ORDER"}</Button>
      </form>
    </div>
  );
}
