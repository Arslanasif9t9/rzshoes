import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { changeSize, removeFromCart, setQuantity } from "@/lib/cart";
import { useLiveCart } from "@/lib/use-live-cart";
import { problemText, useQuote } from "@/lib/quote";
import { SiteLayout } from "@/components/storefront";
import { CouponBox } from "@/components/coupon-box";
import { OrderTotals } from "@/components/order-totals";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/cart")({
  ssr: false,
  head: () => ({ meta: [{ title: "Your Bag — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: CartPage,
});

const rs = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;

function CartPage() {
  const { items, unavailable, info, subtotal, fee, total, store } = useLiveCart();
  const payable = items.filter((i) => !unavailable.has(i.sku));
  const quote = useQuote(payable);
  const q = quote.data;
  const totals = q ?? { subtotal, discount: 0, delivery_fee: fee, total, discount_label: "" };
  const problems = q?.problems.filter((p) => p.reason === "stock") ?? [];
  const blocked = unavailable.size > 0 || problems.length > 0;

  if (items.length === 0) {
    return <SiteLayout><div className="section-shell py-24 text-center"><ShoppingBag className="mx-auto size-10 text-primary" /><h1 className="mt-4 text-4xl text-primary">Your bag is empty</h1><p className="mt-2 text-sm text-muted-foreground">Pick a pair you love and add it to your bag.</p><Button asChild className="mt-6 rounded-none text-xs"><Link to="/shop">EXPLORE THE COLLECTION</Link></Button></div></SiteLayout>;
  }

  return <SiteLayout>
    <div className="section-shell py-10">
      <h1 className="text-4xl text-primary">Your Bag</h1>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="divide-y divide-border border border-border bg-card">
          {items.map((i) => {
            const gone = unavailable.has(i.sku);
            const meta = info.get(i.sku);
            const stock = meta?.stock ?? 20;
            const sizes = meta?.sizes ?? [];
            return <div key={`${i.sku}-${i.size}`} className="flex gap-4 p-4">
              <Link to="/product/$slug" params={{ slug: i.slug }}><img src={i.image} alt={i.name} className="size-24 shrink-0 bg-background object-cover" /></Link>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">{i.sku}</p>
                {gone ? <p className="mt-2 text-xs text-destructive">This product is no longer available. Please remove it.</p> : <p className="mt-1 text-sm text-primary">{rs(i.price)}</p>}
                {!gone && sizes.length > 0 && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">Size
                    <select aria-label={`Size for ${i.name}`} value={i.size} onChange={(e) => changeSize(i.sku, i.size, e.target.value)} className="h-8 border border-border bg-background px-2 text-xs text-foreground">
                      <option value="">Choose later (optional)</option>
                      {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                )}
                {!gone && sizes.length === 0 && i.size && <p className="mt-1 text-xs text-muted-foreground">Size {i.size}</p>}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center border border-border">
                    <Button variant="ghost" size="icon" className="size-8" aria-label="Decrease quantity" disabled={gone || i.quantity <= 1} onClick={() => setQuantity(i.sku, i.size, i.quantity - 1)}><Minus /></Button>
                    <span className="w-8 text-center text-sm" aria-live="polite">{i.quantity}</span>
                    <Button variant="ghost" size="icon" className="size-8" aria-label="Increase quantity" disabled={gone || i.quantity >= 20 || i.quantity >= stock} onClick={() => setQuantity(i.sku, i.size, i.quantity + 1)}><Plus /></Button>
                  </div>
                  <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Remove ${i.name}`} title="Remove" onClick={() => removeFromCart(i.sku, i.size)}><Trash2 /></Button>
                </div>
              </div>
            </div>;
          })}
        </div>
        <aside className="border border-border bg-card p-5">
          <h2 className="text-xl text-primary">Order summary</h2>
          <OrderTotals totals={totals} threshold={store.free_delivery_threshold} estimate={store.delivery_estimate} />
          <CouponBox quote={q} />
          {problems.map((p) => <p key={p.sku} className="mt-3 text-xs text-destructive">{problemText(p)}. Please lower the quantity or remove it.</p>)}
          {blocked ? <Button disabled className="mt-5 h-12 w-full rounded-none text-xs">{unavailable.size > 0 ? "REMOVE UNAVAILABLE ITEMS" : "FIX STOCK ISSUES"}</Button> : <Button asChild className="mt-5 h-12 w-full rounded-none text-xs"><Link to="/checkout">PROCEED TO CHECKOUT</Link></Button>}
          <Button asChild variant="ghost" className="mt-2 w-full text-xs"><Link to="/shop">Continue shopping</Link></Button>
        </aside>
      </div>
    </div>
  </SiteLayout>;
}
