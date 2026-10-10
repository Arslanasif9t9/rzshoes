import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { Reveal } from '@/components/storefront-sliders';
import type { Product } from '@/lib/catalog';

export function HomeEdits({ products }: { products: Product[] }) {
  // Each editorial tile is tied to a specific product (by SKU) so its copy always
  // matches the shoe shown; a tile is hidden if that product is unpublished/removed.
  const bySku = (sku: string) => products.find(product => product.id === sku);
  const edits = [
    { product: bySku('RZ-101'), title: 'A touch of sparkle', label: 'THE CELEBRATION EDIT' },
    { product: bySku('RZ-102'), title: 'Always in style', label: 'THE BLACK EDIT' },
    { product: bySku('RZ-105'), title: 'Make an entrance', label: 'THE EVENING EDIT' },
  ];
  if (!edits.some(edit => edit.product)) return null;
  return <section className="border-y border-border bg-card/40 py-12 md:py-16"><div className="section-shell">
    <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs text-primary">CURATED BY R.Z SHOES</p><h2 className="text-4xl md:text-5xl">Find your moment.</h2></div><Link to="/shop" className="flex items-center gap-2 border-b border-primary pb-1 text-xs text-primary">EXPLORE THE COLLECTION <ArrowUpRight className="size-4" /></Link></Reveal>
    <div className="grid gap-7 md:grid-cols-3">{edits.map(({ product, title, label }) => product && <Reveal key={label}><Link to="/product/$slug" params={{ slug: product.slug }} className="editorial-link group block"><div className="relative aspect-[4/3] overflow-hidden"><img src={product.image} alt={product.name} loading="lazy" width={1024} height={1024} className="size-full object-cover transition-transform duration-700 group-hover:scale-105"/><span className="absolute bottom-4 right-4 grid size-10 place-items-center rounded-full border border-primary bg-background/80 text-primary transition-transform group-hover:-rotate-45"><ArrowUpRight className="size-5" /></span></div><p className="mt-5 text-[10px] text-primary">{label}</p><h3 className="mt-1 text-3xl">{title}</h3><p className="mt-2 text-xs text-muted-foreground">{product.name} <span className="mx-2 text-primary">/</span> Rs. {product.price.toLocaleString('en-PK')}</p></Link></Reveal>)}</div>
  </div></section>;
}