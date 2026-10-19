import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { addToCart } from "@/lib/cart";
import type { Product } from "@/lib/catalog";

/** Tiny UI state for the floating bag: a counter that ticks on every add, and whether the visitor hid the pill. */
const DISMISS_KEY = "rz-bag-hidden";
let pulse = 0;
let dismissed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  try { dismissed = sessionStorage.getItem(DISMISS_KEY) === "1"; } catch { /* storage unavailable */ }
}

export function dismissBag() {
  dismissed = true;
  try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch { /* ignore */ }
  emit();
}
function bagAdded() {
  pulse += 1;
  dismissed = false;
  try { sessionStorage.removeItem(DISMISS_KEY); } catch { /* ignore */ }
  emit();
}

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useBagPulse = () => useSyncExternalStore(subscribe, () => pulse, () => 0);
export const useBagDismissed = () => useSyncExternalStore(subscribe, () => dismissed, () => false);

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A small copy of the product image flies from the button to the bag. Purely visual; skipped for reduced motion. */
function fly(from: Element | null | undefined, image: string) {
  if (!from || reducedMotion() || typeof document === "undefined" || !("animate" in HTMLElement.prototype)) return;
  const a = from.getBoundingClientRect();
  const target = document.querySelector("[data-bag-target]")?.getBoundingClientRect();
  const endX = target ? target.left + target.width / 2 : window.innerWidth - 56;
  const endY = target ? target.top + target.height / 2 : window.innerHeight - 110;
  const size = 56;
  const el = document.createElement("img");
  el.src = image; el.alt = ""; el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, { position: "fixed", left: `${a.left + a.width / 2 - size / 2}px`, top: `${a.top + a.height / 2 - size / 2}px`, width: `${size}px`, height: `${size}px`, objectFit: "cover", borderRadius: "9999px", zIndex: "80", pointerEvents: "none", boxShadow: "0 8px 24px rgba(0,0,0,.35)" });
  document.body.appendChild(el);
  const dx = endX - (a.left + a.width / 2), dy = endY - (a.top + a.height / 2);
  const anim = el.animate(
    [{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 70}px) scale(.8)`, opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px, ${dy}px) scale(.2)`, opacity: 0.4 }],
    { duration: 700, easing: "cubic-bezier(.4,.1,.3,1)" },
  );
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
}

/** The one way to put a product in the bag. Size is optional: the customer can choose it later in the bag or tell us on the confirmation call. */
export function addProductToBag(product: Pick<Product, "id" | "slug" | "name" | "image" | "price" | "stock">, opts: { size?: string; quantity?: number; from?: Element | null } = {}) {
  if (product.stock <= 0) { toast.error("Sorry, this pair is sold out."); return false; }
  addToCart({ sku: product.id, slug: product.slug, name: product.name, image: product.image, price: product.price, size: opts.size ?? "" }, opts.quantity ?? 1);
  fly(opts.from, product.image);
  bagAdded();
  toast.success(`${product.name} added to your bag`, { duration: 2200 });
  return true;
}
