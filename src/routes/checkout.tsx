import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { clearCart } from "@/lib/cart";
import { customerQuery, saveProfile } from "@/lib/customer";
import { readGuestDetails, saveGuestDetails, saveLastOrder } from "@/lib/last-order";
import { problemText, setCouponCode, useCouponCode, useQuote } from "@/lib/quote";
import { useLiveCart } from "@/lib/use-live-cart";
import { SiteLayout } from "@/components/storefront";
import { CouponBox } from "@/components/coupon-box";
import { OrderTotals } from "@/components/order-totals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/checkout")({
  ssr: false,
  head: () => ({ meta: [{ title: "Checkout — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: CheckoutPage,
});

const rs = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;

function Step({ n, title }: { n: number; title: string }) {
  return <h2 className="flex items-center gap-3 text-lg text-primary"><span className="grid size-7 place-items-center rounded-full border border-primary text-xs">{n}</span>{title}</h2>;
}

function CheckoutPage() {
  const { items, unavailable, subtotal, fee, total, loading, store } = useLiveCart();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const customer = useQuery(customerQuery);
  const coupon = useCouponCode();
  const [form, setForm] = useState({ name: "", phone: "", city: "", address: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const payable = items.filter((i) => !unavailable.has(i.sku));
  const quote = useQuote(payable, form.phone);
  const q = quote.data;
  const totals = q ?? { subtotal, discount: 0, delivery_fee: fee, total, discount_label: "" };
  const stockProblems = q?.problems.filter((p) => p.reason === "stock") ?? [];

  // Returning guests: fill in what they used last time. Signed-in customers: fill in their saved details.
  useEffect(() => {
    const g = readGuestDetails();
    if (g) setForm((f) => ({ name: f.name || g.name, phone: f.phone || g.phone, city: f.city || g.city, address: f.address || g.address, notes: f.notes }));
  }, []);
  useEffect(() => {
    const p = customer.data?.profile;
    if (p) setForm((f) => ({ name: f.name || p.full_name, phone: f.phone || p.phone, city: f.city || p.city, address: f.address || p.address, notes: f.notes }));
  }, [customer.data]);

  if (items.length === 0) {
    return <SiteLayout><div className="section-shell py-24 text-center"><h1 className="text-4xl text-primary">Your bag is empty</h1><Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button></div></SiteLayout>;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    const name = form.name.trim(), phone = form.phone.trim(), city = form.city.trim(), address = form.address.trim();
    if (name.length < 2) return void toast.error("Please enter your name.");
    if (!/^\+?[0-9 -]{10,15}$/.test(phone)) return void toast.error("Please enter a valid phone number, for example 0300 1234567.");
    if (city.length < 2) return void toast.error("Please enter your city.");
    if (address.length < 5) return void toast.error("Please enter your full address.");
    if (unavailable.size > 0) return void toast.error("Your bag has a product that is no longer available. Please remove it first.");
    if (stockProblems.length > 0) return void toast.error(problemText(stockProblems[0]!));
    lock.current = true; setBusy(true);
    const { data, error } = await supabase.rpc("place_order", {
      _customer: { name, phone, city, address, notes: form.notes.trim() },
      _items: payable.map((i) => ({ sku: i.sku, size: i.size, quantity: i.quantity })),
      _coupon: coupon || null,
    });
    if (error || !data) {
      lock.current = false; setBusy(false);
      toast.error(error?.message ?? "We could not place your order. Please try again.");
      void qc.invalidateQueries({ queryKey: ["quote"] });
      return;
    }
    saveLastOrder({
      number: data, name, phone, city, address, subtotal: totals.subtotal, discount: totals.discount, discountLabel: totals.discount_label, deliveryFee: totals.delivery_fee, total: totals.total,
      items: payable.map((i) => ({ name: i.name, size: i.size, quantity: i.quantity, price: i.price, image: i.image })),
    });
    if (customer.data?.userId) void saveProfile(customer.data.userId, { full_name: name, phone, city, address });
    else saveGuestDetails({ name, phone, city, address });
    clearCart();
    setCouponCode("");
    void qc.invalidateQueries({ queryKey: ["products"] });
    navigate({ to: "/order-confirmed/$number", params: { number: data } });
  }

  return <SiteLayout>
    <div className="section-shell py-10">
      <Link to="/cart" className="text-xs text-muted-foreground hover:text-primary">← BACK TO BAG</Link>
      <h1 className="mt-4 text-4xl text-primary">Checkout</h1>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={submit} className="grid gap-4 border border-border bg-card p-5 sm:p-6">
          <Step n={1} title="Your details" />
          {customer.data && !customer.data.userId && <p className="text-xs text-muted-foreground">No account needed. Just fill in your details below. <Link to="/login" search={{ redirect: "/checkout" }} className="text-primary underline">Sign in</Link> if you already have an account and want rewards on this order.</p>}
          <div className="space-y-2"><Label htmlFor="name">Full name</Label><Input id="name" autoComplete="name" maxLength={100} value={form.name} onChange={set("name")} required /></div>
          <div className="space-y-2"><Label htmlFor="phone">Phone / WhatsApp number</Label><Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={form.phone} onChange={set("phone")} required /></div>
          <div className="space-y-2"><Label htmlFor="city">City</Label><Input id="city" autoComplete="address-level2" maxLength={80} value={form.city} onChange={set("city")} required /></div>
          <div className="space-y-2"><Label htmlFor="address">Complete address</Label><Textarea id="address" autoComplete="street-address" maxLength={400} rows={3} value={form.address} onChange={set("address")} required /></div>
          <div className="space-y-2"><Label htmlFor="notes">Order notes (optional)</Label><Textarea id="notes" maxLength={500} rows={2} placeholder="For example your shoe size, or the best time to call" value={form.notes} onChange={set("notes")} /></div>
          <Step n={2} title="Payment" />
          <div className="border border-primary/40 p-3 text-sm"><b className="text-primary">Cash on Delivery</b><p className="mt-1 text-xs text-muted-foreground">Pay the rider when your order arrives.{store.delivery_estimate ? ` Delivery in ${store.delivery_estimate}.` : ""}</p></div>
          <Step n={3} title="Place your order" />
          <Button type="submit" disabled={busy || loading || payable.length === 0 || stockProblems.length > 0} className="h-12 rounded-none text-xs">{busy ? "PLACING ORDER…" : `PLACE ORDER · ${rs(totals.total)}`}</Button>
        </form>
        <aside className="border border-border bg-card p-5">
          <h2 className="text-xl text-primary">Your order</h2>
          <ul className="mt-4 divide-y divide-border">
            {items.map((i) => <li key={`${i.sku}-${i.size}`} className="flex gap-3 py-3 text-sm">
              <img src={i.image} alt={i.name} className="size-14 shrink-0 bg-background object-cover" />
              <div className="min-w-0 flex-1"><p className="truncate">{i.name}</p><p className="text-xs text-muted-foreground">{i.size ? `Size ${i.size} · ` : ""}Qty {i.quantity}</p>{unavailable.has(i.sku) && <p className="text-xs text-destructive">No longer available</p>}</div>
              <span>{rs(i.price * i.quantity)}</span>
            </li>)}
          </ul>
          <OrderTotals totals={totals} threshold={store.free_delivery_threshold} />
          <CouponBox quote={q} />
          {stockProblems.map((p) => <p key={p.sku} className="mt-3 text-xs text-destructive">{problemText(p)}. <Link to="/cart" className="underline">Update your bag</Link>.</p>)}
          {unavailable.size > 0 && <p className="mt-3 text-xs text-destructive">Your bag has an unavailable product. <Link to="/cart" className="underline">Go to your bag to remove it</Link>.</p>}
        </aside>
      </div>
    </div>
  </SiteLayout>;
}
