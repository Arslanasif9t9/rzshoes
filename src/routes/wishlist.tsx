import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { PageIntro, ProductGrid, SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";
import { fetchProducts } from "@/lib/products";
import { useWishlist } from "@/lib/wishlist";

export const Route = createFileRoute("/wishlist")({
  ssr: false,
  head: () => ({ meta: [{ title: "My Wishlist — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: WishlistPage,
});

function WishlistPage() {
  const saved = useWishlist();
  const products = useQuery({ queryKey: ["products", "published"], queryFn: fetchProducts });
  const items = (products.data ?? []).filter((p) => saved.includes(p.id));
  return <SiteLayout>
    <PageIntro eyebrow="SAVED FOR LATER" title="My Wishlist" copy="Pairs you love, saved on this device. Sign in and they follow you everywhere." />
    <section className="section-shell py-10">
      {products.isLoading && <p className="text-center text-sm text-muted-foreground">Loading…</p>}
      {!products.isLoading && items.length === 0 && (
        <div className="py-10 text-center"><Heart className="mx-auto size-10 text-primary" /><p className="mt-3 text-sm text-muted-foreground">Nothing saved yet. Tap the heart on any pair to keep it here.</p><Button asChild className="mt-6 rounded-none text-xs"><Link to="/shop">EXPLORE THE COLLECTION</Link></Button></div>
      )}
      {items.length > 0 && <ProductGrid items={items} />}
    </section>
  </SiteLayout>;
}
