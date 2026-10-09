import { useMemo, useState } from "react";
import { PageIntro, ProductGrid, SiteLayout } from "@/components/storefront";
import type { Product } from "@/lib/catalog";

export function CatalogPage({ title, eyebrow, copy, filter, products }: { title: string; eyebrow: string; copy: string; filter?: (product: Product) => boolean; products: Product[] }) {
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("featured");
  const items = useMemo(() => {
    let next = filter ? products.filter(filter) : [...products];
    if (category !== "All") next = next.filter(product => product.category === category);
    if (sort === "low") next.sort((a, b) => a.price - b.price);
    if (sort === "high") next.sort((a, b) => b.price - a.price);
    return next;
  }, [products, category, sort, filter]);
  return <SiteLayout><PageIntro eyebrow={eyebrow} title={title} copy={copy} /><section className="section-shell py-10"><div className="mb-7 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between"><div className="flex min-w-0 gap-2 overflow-x-auto">{["All", "Heels", "Sandals", "Pumps", "Flats", "Wedges"].map(item => <button key={item} onClick={() => setCategory(item)} className={`shrink-0 border px-4 py-2 text-xs ${category === item ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>{item}</button>)}</div><select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort products" className="shrink-0 border border-border bg-card px-3 py-2 text-xs"><option value="featured">Featured</option><option value="low">Price: Low to high</option><option value="high">Price: High to low</option></select></div>{items.length ? <ProductGrid items={items} /> : <p className="py-20 text-center text-muted-foreground">No products found in this category.</p>}</section></SiteLayout>;
}