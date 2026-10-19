import { useSyncExternalStore } from "react";

export type CartItem = { sku: string; slug: string; name: string; image: string; price: number; size: string; quantity: number };

const KEY = "rz-cart-v1";
const MAX_QTY = 20;
const EMPTY: CartItem[] = [];
let items: CartItem[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function valid(x: unknown): x is CartItem {
  const i = x as CartItem;
  return !!i && typeof i.sku === "string" && typeof i.slug === "string" && typeof i.name === "string" && typeof i.image === "string"
    && typeof i.size === "string" && Number.isFinite(i.price) && Number.isInteger(i.quantity) && i.quantity > 0;
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(parsed)) items = parsed.filter(valid).map((i) => ({ ...i, quantity: Math.min(i.quantity, MAX_QTY) }));
  } catch { /* storage unavailable or corrupt: start with an empty bag */ }
}

function commit(next: CartItem[]) {
  items = next.length ? next : EMPTY;
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    loaded = false; items = EMPTY; load();
    listeners.forEach((l) => l());
  });
}

const same = (i: CartItem, sku: string, size: string) => i.sku === sku && i.size === size;

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1) {
  load();
  const found = items.find((i) => same(i, item.sku, item.size));
  if (found) commit(items.map((i) => (i === found ? { ...i, ...item, quantity: Math.min(MAX_QTY, i.quantity + quantity) } : i)));
  else commit([...items, { ...item, quantity: Math.min(MAX_QTY, quantity) }]);
}
export function setQuantity(sku: string, size: string, quantity: number) {
  load();
  const q = Math.max(1, Math.min(MAX_QTY, Math.floor(quantity)));
  commit(items.map((i) => (same(i, sku, size) ? { ...i, quantity: q } : i)));
}
/** Optional size chosen (or changed) inside the bag. Merges with an identical line if one exists. */
export function changeSize(sku: string, from: string, to: string) {
  load();
  const line = items.find((i) => same(i, sku, from));
  if (!line || from === to) return;
  const other = items.find((i) => same(i, sku, to));
  if (other) commit(items.filter((i) => i !== line).map((i) => (i === other ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + line.quantity) } : i)));
  else commit(items.map((i) => (i === line ? { ...i, size: to } : i)));
}
export function removeFromCart(sku: string, size: string) { load(); commit(items.filter((i) => !same(i, sku, size))); }
export function clearCart() { load(); commit([]); }
/** Refreshes display price/name/image from the live catalogue. */
export function refreshCartDetails(latest: Map<string, Pick<CartItem, "price" | "name" | "image" | "slug">>) {
  load();
  let changed = false;
  const next = items.map((i) => {
    const l = latest.get(i.sku);
    if (!l || (l.price === i.price && l.name === i.name && l.image === i.image && l.slug === i.slug)) return i;
    changed = true;
    return { ...i, ...l };
  });
  if (changed) commit(next);
}

export const cartCount = (list: CartItem[]) => list.reduce((n, i) => n + i.quantity, 0);
export const cartSubtotal = (list: CartItem[]) => list.reduce((n, i) => n + i.price * i.quantity, 0);

function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
function snapshot() { load(); return items; }
export function useCart(): CartItem[] { return useSyncExternalStore(subscribe, snapshot, () => EMPTY); }
