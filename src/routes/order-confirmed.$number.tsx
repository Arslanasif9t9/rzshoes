import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { claimOrder, customerQuery, saveProfile } from "@/lib/customer";
import { readLastOrder, setPendingClaim, type OrderSnapshot } from "@/lib/last-order";
import { rs } from "@/lib/admin-orders";
import { useStore, waUrl } from "@/lib/store-settings";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/order-confirmed/$number")({
  head: () => ({ meta: [{ title: "Order Confirmed — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: Confirmed,
});

/** Optional one-step account for a guest: the order they just placed is linked to it. */
function SaveAccount({ snap }: { snap: OrderSnapshot }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"" | "linked" | "confirm">("");
  async function create(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) { toast.error("Password must be at least 8 characters."); return; }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/account`, data: { full_name: snap.name } } });
    if (error) { setBusy(false); toast.error(error.message); return; }
    if (data.session && data.user) {
      await claimOrder(snap.number, snap.phone);
      await saveProfile(data.user.id, { full_name: snap.name, phone: snap.phone, city: snap.city, address: snap.address });
      void qc.invalidateQueries({ queryKey: ["customer"] });
      setDone("linked");
    } else {
      setPendingClaim(snap.number, snap.phone);
      setDone("confirm");
    }
    setBusy(false);
  }
  if (done === "linked") return <div className="mx-auto mt-10 max-w-md border border-primary/40 p-5 text-sm"><p className="font-semibold text-primary">Your account is ready</p><p className="mt-1 text-muted-foreground">This order is saved in your account. <Link to="/account/orders" className="text-primary underline">See my orders</Link></p></div>;
  if (done === "confirm") return <div className="mx-auto mt-10 max-w-md border border-primary/40 p-5 text-sm"><p className="font-semibold text-primary">Check your e-mail</p><p className="mt-1 text-muted-foreground">Confirm your e-mail, then sign in. This order will be added to your account automatically.</p></div>;
  return (
    <form onSubmit={create} className="mx-auto mt-10 max-w-md border border-border bg-card p-5 text-left">
      <h2 className="text-xl text-primary">Save your details for next time</h2>
      <p className="mt-1 text-xs text-muted-foreground">Optional. Track every order, earn badges and rewards, and check out faster.</p>
      <div className="mt-4 space-y-2"><Label htmlFor="acc-email">E-mail</Label><Input id="acc-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <div className="mt-3 space-y-2"><Label htmlFor="acc-password">Password</Label><Input id="acc-password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
      <Button type="submit" disabled={busy} className="mt-4 h-11 w-full rounded-none text-xs">{busy ? "CREATING…" : "CREATE MY ACCOUNT"}</Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">No thanks? You can simply close this page. Your order is already placed.</p>
    </form>
  );
}

function Confirmed() {
  const { number } = Route.useParams();
  const store = useStore();
  const customer = useQuery(customerQuery);
  const [snap, setSnap] = useState<OrderSnapshot | null>(null);
  useEffect(() => { setSnap(readLastOrder(number)); }, [number]);
  const ok = /^RZ\d{3,}$/.test(number);
  const wa = waUrl(store.contact_number, `Assalam-o-Alaikum! I placed an order on R.Z Shoes. Order number: ${number}`);
  const signedIn = !!customer.data?.userId;
  return <SiteLayout>
    <div className="section-shell py-16 text-center">
      {ok ? <>
        <CheckCircle2 className="mx-auto size-12 text-primary" />
        <h1 className="mt-4 text-4xl text-primary">Thank you! Your order is placed</h1>
        <p className="mt-6 text-xs text-muted-foreground">ORDER NUMBER</p>
        <p className="mt-1 text-4xl font-medium">{number}</p>
        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-muted-foreground">We will call or message you shortly to confirm your order. Payment is cash on delivery{store.delivery_estimate ? `, and delivery takes ${store.delivery_estimate}` : ""}. Please keep your order number safe.</p>

        {snap && (
          <div className="mx-auto mt-8 max-w-md border border-border bg-card p-5 text-left text-sm">
            <ul className="divide-y divide-border">{snap.items.map((i, n) => <li key={n} className="flex gap-3 py-2"><img src={i.image} alt={i.name} className="size-12 shrink-0 bg-background object-cover" /><div className="min-w-0 flex-1"><p className="truncate">{i.name}</p><p className="text-xs text-muted-foreground">{i.size ? `Size ${i.size} · ` : ""}Qty {i.quantity}</p></div><span>{rs(i.price * i.quantity)}</span></li>)}</ul>
            <dl className="mt-3 space-y-1 border-t border-border pt-3">
              {snap.discount > 0 && <div className="flex justify-between text-primary"><dt>{snap.discountLabel || "Discount"}</dt><dd>− {rs(snap.discount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{snap.deliveryFee === 0 ? "Free" : rs(snap.deliveryFee)}</dd></div>
              <div className="flex justify-between text-base"><dt>Total to pay on delivery</dt><dd className="font-medium text-primary">{rs(snap.total)}</dd></div>
            </dl>
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">Delivering to {snap.name}, {snap.address}, {snap.city}</p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild className="h-12 rounded-none text-xs"><Link to="/track" search={{ number }}>TRACK YOUR ORDER</Link></Button>
          <Button asChild variant="outline" className="h-12 rounded-none text-xs"><Link to="/shop">CONTINUE SHOPPING</Link></Button>
        </div>
        {snap && customer.isFetched && !signedIn && <SaveAccount snap={snap} />}
        <p className="mt-8 text-xs text-muted-foreground">Need help? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline"><MessageCircle className="size-3.5" /> Message us on WhatsApp</a></p>
      </> : <>
        <h1 className="text-4xl text-primary">Order not found</h1>
        <Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button>
      </>}
    </div>
  </SiteLayout>;
}
