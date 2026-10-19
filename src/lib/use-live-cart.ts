import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { cartSubtotal, refreshCartDetails, useCart } from "@/lib/cart";
import { fetchProducts } from "@/lib/products";
import { deliveryFeeFor, useStore } from "@/lib/store-settings";

/** Bag + live prices + delivery summary. Items no longer published are flagged `unavailable`. */
export function useLiveCart() {
  const items = useCart();
  const products = useQuery({ queryKey: ["products", "published"], queryFn: fetchProducts });
  const store = useStore();
  const info = useMemo(() => (products.data ? new Map(products.data.map((p) => [p.id, { stock: p.stock, sizes: p.sizes }])) : new Map<string, { stock: number; sizes: string[] }>()), [products.data]);
  const latest = useMemo(() => (products.data ? new Map(products.data.map((p) => [p.id, { price: p.price, name: p.name, image: p.image, slug: p.slug }])) : null), [products.data]);
  useEffect(() => { if (latest) refreshCartDetails(latest); }, [latest]);

  const unavailable = useMemo(() => (latest ? new Set(items.filter((i) => !latest.has(i.sku)).map((i) => i.sku)) : new Set<string>()), [latest, items]);
  const payable = items.filter((i) => !unavailable.has(i.sku));
  const subtotal = cartSubtotal(payable);
  const fee = payable.length ? deliveryFeeFor(subtotal, store) : 0;
  return { items, unavailable, info, subtotal, fee, total: subtotal + fee, store, loading: products.isLoading };
}
