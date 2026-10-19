import { Link, useRouterState } from "@tanstack/react-router";
import { ShoppingBag, X } from "lucide-react";
import { cartCount, cartSubtotal, useCart } from "@/lib/cart";
import { dismissBag, useBagDismissed, useBagPulse } from "@/lib/bag-ui";

const HIDDEN_ON = ["/cart", "/checkout", "/order-confirmed", "/admin", "/auth", "/login", "/reset-password"];

/** Round bag pill above the WhatsApp button. The visitor can hide it with X; it comes back on the next add. */
export function FloatingBag() {
  const items = useCart();
  const pulse = useBagPulse();
  const dismissed = useBagDismissed();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const count = cartCount(items);
  if (!count || dismissed || HIDDEN_ON.some((p) => path.startsWith(p))) return null;
  return (
    <div className="fixed bottom-[5.5rem] right-5 z-40">
      <div key={pulse} data-bag-target className="bag-pop flex items-center rounded-full bg-primary text-primary-foreground shadow-2xl">
        <Link to="/cart" aria-label={`Open bag, ${count} items`} className="flex items-center gap-2 py-2.5 pl-4 pr-2 text-xs font-bold">
          <ShoppingBag className="size-4" />
          <span>{count} {count === 1 ? "item" : "items"}</span>
          <span className="opacity-70">·</span>
          <span>Rs. {cartSubtotal(items).toLocaleString("en-PK")}</span>
        </Link>
        <button type="button" aria-label="Hide bag" title="Hide" onClick={dismissBag} className="mr-1.5 grid size-7 place-items-center rounded-full hover:bg-black/15"><X className="size-3.5" /></button>
      </div>
    </div>
  );
}
