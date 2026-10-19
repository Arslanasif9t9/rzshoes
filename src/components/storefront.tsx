import { Link } from "@tanstack/react-router";
import { Check, Heart, MapPin, Menu, Search, ShoppingBag, UserRound, X, Instagram, Facebook, Music2, MessageCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Product } from "@/lib/catalog";
import { formatPhone, telHref, useStore, waUrl } from "@/lib/store-settings";
import { cartCount, useCart } from "@/lib/cart";
import { addProductToBag } from "@/lib/bag-ui";
import { syncWishlist, useWishlist } from "@/lib/wishlist";
import { FloatingBag } from "@/components/floating-bag";
import { ChatWidget } from "@/components/chat-widget";
import { openChat } from "@/lib/support";
import { WishlistButton } from "@/components/wishlist-button";

import { Button } from "@/components/ui/button";

const nav = [
  ["HOME", "/"], ["SHOP", "/shop"], ["NEW ARRIVALS", "/new-arrivals"],
  ["BEST SELLERS", "/best-sellers"], ["SALE", "/sale"], ["ABOUT US", "/about"], ["CONTACT US", "/contact"],
] as const;

export function Logo() {
  return <Link to="/" className="flex shrink-0 flex-col items-center text-primary" aria-label="R.Z Shoes home"><span className="font-display text-[2.1rem] leading-[.7]">R.Z</span><span className="mt-2 text-[.55rem] tracking-[.34em]">SHOES</span><span className="mt-1 text-[.35rem] tracking-[.2em]">FOR LADIES & KIDS</span></Link>;
}

export function Header() {
  const [open, setOpen] = useState(false);
  const store = useStore();
  const bag = cartCount(useCart());
  const saved = useWishlist().length;
  return <>
    {store.announcement_enabled && store.announcement_text.trim() && <div className="bg-primary px-4 py-2 text-center text-xs font-semibold text-primary-foreground">{store.announcement_text}</div>}
    <div className="border-b border-border bg-card text-[.62rem] text-muted-foreground">
      <div className="section-shell grid min-h-9 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 md:grid-cols-3">
        <span className="truncate"><MapPin className="mr-1 inline size-3 text-primary" /> {store.store_address}</span>
        <span className="hidden text-center md:block">🚚 CASH ON DELIVERY ALL OVER PAKISTAN</span>
        <a className="shrink-0 text-right" href={telHref(store.contact_number)}>Customer Support: <b className="text-foreground">{formatPhone(store.contact_number)}</b></a>
      </div>
    </div>
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="section-shell grid min-h-20 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-5">
        <Logo />
        <nav className="hidden items-center justify-center gap-5 xl:gap-7 lg:flex" aria-label="Main navigation">
          {nav.map(([label, to]) => <Link key={to} to={to} activeOptions={{ exact: to === "/" }} className="text-[.68rem] font-semibold text-muted-foreground transition-colors hover:text-primary" activeProps={{ className: "text-primary" }}>{label}</Link>)}
        </nav>
        <div className="flex items-center justify-end gap-1 sm:gap-3">
          <Button asChild variant="ghost" size="icon" className="text-foreground hover:text-primary" title="Search" aria-label="Search"><Link to="/search"><Search className="size-[18px]" /></Link></Button>
          <Button asChild variant="ghost" size="icon" className="text-foreground hover:text-primary" title="My account" aria-label="My account"><Link to="/account"><UserRound className="size-[18px]" /></Link></Button>
          <Button asChild variant="ghost" size="icon" className="relative text-foreground hover:text-primary" title="Wishlist" aria-label={saved ? `Wishlist, ${saved} saved` : "Wishlist"}><Link to="/wishlist"><Heart className="size-[18px]" />{saved > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[.6rem] font-bold leading-4 text-primary-foreground">{saved}</span>}</Link></Button>
          <Button variant="ghost" size="icon" onClick={() => setOpen(!open)} className="lg:hidden" aria-label="Toggle menu" aria-expanded={open}>{open ? <X /> : <Menu />}</Button>
        </div>
      </div>
      {open && <nav className="section-shell grid border-t border-border py-3 lg:hidden" aria-label="Mobile navigation">{nav.map(([label, to]) => <Link key={to} to={to} onClick={() => setOpen(false)} className="border-b border-border/50 py-3 text-sm">{label}</Link>)}<Link to="/cart" onClick={() => setOpen(false)} className="border-b border-border/50 py-3 text-sm">MY BAG{bag > 0 ? ` (${bag})` : ""}</Link><Link to="/track" onClick={() => setOpen(false)} className="border-b border-border/50 py-3 text-sm">TRACK ORDER</Link>{store.chat_enabled && <button type="button" onClick={() => { setOpen(false); openChat(); }} className="py-3 text-left text-sm">CHAT WITH US</button>}</nav>}
    </header>
  </>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <div className="mb-8 flex min-w-0 items-center justify-center gap-4"><span className="h-px w-6 shrink-0 gold-rule sm:w-16" /><h2 className="text-center text-2xl text-primary sm:text-4xl">{children}</h2><span className="h-px w-6 shrink-0 gold-rule sm:w-16" /></div>;
}

export function ProductCard({ product }: { product: Product }) {
  const [added, setAdded] = useState(false);
  const soldOut = product.stock <= 0;
  return <article className="store-product group border border-border bg-card">
    <div className="relative aspect-square overflow-hidden bg-muted">
      <Link to="/product/$slug" params={{ slug: product.slug }} aria-label={`View ${product.name}`} className="block size-full"><img src={product.image} alt={product.name} width={1024} height={1024} loading="lazy" className={`size-full object-cover transition-transform duration-500 group-hover:scale-[1.035] ${soldOut ? "opacity-60" : ""}`} /></Link>
      {soldOut ? <span className="absolute left-2 top-2 bg-foreground px-2 py-1 text-[.55rem] font-bold text-background">SOLD OUT</span> : product.badge && <span className="absolute left-2 top-2 bg-primary px-2 py-1 text-[.55rem] font-bold text-primary-foreground">{product.badge}</span>}
      <WishlistButton sku={product.id} name={product.name} className="absolute right-2 top-2" />
    </div>
    <div className="product-details text-center">
      <p className="text-[.62rem] text-muted-foreground">{product.category} · {product.id}</p>
      <h3 className="mt-1 truncate text-base text-foreground"><Link to="/product/$slug" params={{ slug: product.slug }} className="hover:text-primary">{product.name}</Link></h3>
      <div className="mt-1 flex justify-center gap-2 text-sm"><strong>Rs. {product.price.toLocaleString("en-PK")}</strong>{product.oldPrice && <s className="text-muted-foreground">Rs. {product.oldPrice.toLocaleString("en-PK")}</s>}</div>
      <p className="mb-2 mt-1 h-4 text-[.62rem] text-destructive">{!soldOut && product.stock <= 5 ? `Only ${product.stock} left` : ""}</p>
      <button type="button" disabled={soldOut} aria-live="polite"
        onClick={(e) => { if (addProductToBag(product, { from: e.currentTarget })) { setAdded(true); window.setTimeout(() => setAdded(false), 1600); } }}
        className={`flex min-h-9 w-full items-center justify-center gap-2 border px-2 text-[.62rem] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${added ? "border-primary bg-primary text-primary-foreground" : "border-primary text-primary hover:bg-primary hover:text-primary-foreground"}`}>
        {soldOut ? "SOLD OUT" : added ? <><Check className="added-tick size-3.5" /> ADDED</> : <><ShoppingBag className="size-3.5" /> ADD TO BAG</>}
      </button>
    </div>
  </article>;
}

export function ProductGrid({ items }: { items: Product[] }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{items.map(product => <ProductCard key={product.id} product={product} />)}</div>;
}

export function Footer() {
  const store = useStore();
  return <footer className="border-t border-border bg-card pt-10">
    <div className="section-shell grid gap-8 pb-9 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.35fr]">
      <div><Logo /><p className="mt-5 text-xs leading-6 text-muted-foreground">Pakistan's No. 1 ladies footwear store. A perfect combination of style, comfort and quality.</p><div className="mt-4 flex gap-3">{([[Facebook, store.social_facebook, "Facebook"], [Instagram, store.social_instagram, "Instagram"], [Music2, store.social_tiktok, "TikTok"]] as const).filter(([, url]) => url.trim()).map(([Icon, url, label]) => <a key={label} href={url} target="_blank" rel="noreferrer" aria-label={label} className="grid size-8 place-items-center rounded-full border border-border text-primary hover:bg-primary hover:text-primary-foreground"><Icon className="size-4" /></a>)}<a href={waUrl(store.contact_number)} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid size-8 place-items-center rounded-full border border-border text-primary hover:bg-primary hover:text-primary-foreground"><MessageCircle className="size-4" /></a></div></div>
      <FooterLinks title="QUICK LINKS" links={nav.slice(0, 6)} />
      <FooterLinks title="CUSTOMER SERVICE" links={[["Track Your Order", "/track"], ["My Account", "/account"], ["My Bag", "/cart"], ["Wishlist", "/wishlist"], ["Return & Exchange", "/policies/returns"], ["Shipping Policy", "/policies/shipping"], ["Privacy Policy", "/policies/privacy"], ["Terms & Conditions", "/terms"], ["Contact Us", "/contact"]] as const} />
      <div><h3 className="mb-4 text-sm text-primary">HELP & SUPPORT</h3><div className="space-y-3 text-xs text-muted-foreground"><a className="block" href={telHref(store.contact_number)}>{formatPhone(store.contact_number)}</a><a className="block" href={`mailto:${store.contact_email}`}>{store.contact_email}</a><p>Mon – Sun / 10AM – 10PM</p><p>{store.store_address}</p></div></div>
    </div>
    <div className="border-t border-border py-4 text-center text-[.62rem] text-muted-foreground">© 2026 R.Z Shoes. All Rights Reserved. <br /><span className="mt-2 block">Developed by <a href="https://arslanasif9t9.github.io/portfolio--/" target="_blank" rel="noreferrer" className="text-primary hover:underline font-semibold">Arslanasif9t9</a></span></div>
  </footer>;
}

function FooterLinks({ title, links }: { title: string; links: ReadonlyArray<readonly [string, string]> }) {
  return <div><h3 className="mb-4 text-sm text-primary">{title}</h3><div className="grid gap-2">{links.map(([label, to]) => <Link key={to} to={to} className="text-xs text-muted-foreground hover:text-primary">{label}</Link>)}</div></div>;
}

export function SiteLayout({ children }: { children: ReactNode }) {
  const store = useStore();
  useEffect(() => { void syncWishlist(); }, []);
  return <><Header /><main>{children}</main><Footer /><FloatingBag /><ChatWidget /><a href={waUrl(store.contact_number)} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp" className="fixed bottom-5 right-5 z-50 grid size-14 place-items-center rounded-full bg-success text-success-foreground shadow-2xl"><MessageCircle /></a></>;
}

export function PageIntro({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return <section className="border-b border-border bg-card py-14 text-center sm:py-20"><div className="section-shell"><p className="mb-3 text-xs font-bold text-primary">{eyebrow}</p><h1 className="text-4xl text-foreground sm:text-6xl">{title}</h1><p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">{copy}</p></div></section>;
}