import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { cartSubtotal, refreshCartDetails, useCart } from "@/lib/cart";
import { fetchProducts } from "@/lib/products";
import { deliveryFeeFor, deliverySettingsQuery, DEFAULT_DELIVERY } from "@/lib/store-settings";

/** Bag + live prices + delivery summary. Items no longer published are flagged `unavailable`. */
export function useLiveCart() {
  const items = useCart();
  const products = useQuery({ queryKey: ["products", "published"], queryFn: fetchProducts });
  const settings = useQuery(deliverySettingsQuery);
  const latest = useMemo(() => (products.data ? new Map(products.data.map((p) => [p.id, { price: p.price, name: p.name, image: p.image, slug: p.slug }])) : null), [products.data]);
  useEffect(() => { if (latest) refreshCartDetails(latest); }, [latest]);

  const unavailable = useMemo(() => (latest ? new Set(items.filter((i) => !latest.has(i.sku)).map((i) => i.sku)) : new Set<string>()), [latest, items]);
  const payable = items.filter((i) => !unavailable.has(i.sku));
  const subtotal = cartSubtotal(payable);
  const delivery = settings.data ?? DEFAULT_DELIVERY;
  const fee = payable.length ? deliveryFeeFor(subtotal, delivery) : 0;
  return { items, unavailable, subtotal, fee, total: subtotal + fee, delivery, loading: products.isLoading };
}
