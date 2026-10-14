import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { removeFromCart, setQuantity } from "@/lib/cart";
import { useLiveCart } from "@/lib/use-live-cart";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/cart")({
  ssr: false,
  head: () => ({ meta: [{ title: "Your Bag — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: CartPage,
});

const rs = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;

function CartPage() {
  const { items, unavailable, subtotal, fee, total, delivery } = useLiveCart();
  const blocked = items.some((i) => unavailable.has(i.sku));
  const toFree = delivery.free_delivery_threshold != null && fee > 0 ? delivery.free_delivery_threshold - subtotal : 0;

  if (items.length === 0) {
    return <SiteLayout><div className="section-shell py-24 text-center"><ShoppingBag className="mx-auto size-10 text-primary" /><h1 className="mt-4 text-4xl text-primary">Your bag is empty</h1><p className="mt-2 text-sm text-muted-foreground">Apni pasand ki jooti chunein aur bag mein daalein.</p><Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button></div></SiteLayout>;
  }

  return <SiteLayout>
    <div className="section-shell py-10">
      <h1 className="text-4xl text-primary">Your Bag</h1>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="divide-y divide-border border border-border bg-card">
          {items.map((i) => {
            const gone = unavailable.has(i.sku);
            return <div key={`${i.sku}-${i.size}`} className="flex gap-4 p-4">
              <Link to="/product/$slug" params={{ slug: i.slug }}><img src={i.image} alt={i.name} className="size-24 shrink-0 bg-background object-cover" /></Link>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">{i.sku} · Size {i.size}</p>
                {gone ? <p className="mt-2 text-xs text-destructive">Yeh product ab available nahi. Isay remove kar dein.</p> : <p className="mt-1 text-sm text-primary">{rs(i.price)}</p>}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex items-center border border-border">
                    <Button variant="ghost" size="icon" className="size-8" aria-label="Decrease quantity" disabled={gone || i.quantity <= 1} onClick={() => setQuantity(i.sku, i.size, i.quantity - 1)}><Minus /></Button>
                    <span className="w-8 text-center text-sm" aria-live="polite">{i.quantity}</span>
                    <Button variant="ghost" size="icon" className="size-8" aria-label="Increase quantity" disabled={gone || i.quantity >= 20} onClick={() => setQuantity(i.sku, i.size, i.quantity + 1)}><Plus /></Button>
                  </div>
                  <Button variant="ghost" size="icon" className="text-destructive" aria-label={`Remove ${i.name}`} title="Remove" onClick={() => removeFromCart(i.sku, i.size)}><Trash2 /></Button>
                </div>
              </div>
            </div>;
          })}
        </div>
        <aside className="border border-border bg-card p-5">
          <h2 className="text-xl text-primary">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{fee === 0 ? "Free" : rs(fee)}</dd></div>
            <div className="flex justify-between border-t border-border pt-3 text-base"><dt>Total</dt><dd className="font-medium text-primary">{rs(total)}</dd></div>
          </dl>
          {toFree > 0 && <p className="mt-3 text-xs text-muted-foreground">{rs(toFree)} ka aur order karein, delivery free ho jayegi.</p>}
          <p className="mt-3 text-xs text-muted-foreground">Payment: Cash on Delivery</p>
          {blocked ? <Button disabled className="mt-5 h-12 w-full rounded-none text-xs">REMOVE UNAVAILABLE ITEMS</Button> : <Button asChild className="mt-5 h-12 w-full rounded-none text-xs"><Link to="/checkout">PROCEED TO CHECKOUT</Link></Button>}
          <Button asChild variant="ghost" className="mt-2 w-full text-xs"><Link to="/shop">Continue shopping</Link></Button>
        </aside>
      </div>
    </div>
  </SiteLayout>;
}
