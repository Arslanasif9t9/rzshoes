import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Headphones, PackageCheck, RefreshCw, ShieldCheck, Truck, MapPin, Clock3, Mail } from "lucide-react";
import goldHeel from "@/assets/gold-crystal-heel.jpg";
import blackHeel from "@/assets/black-bow-heel.jpg";
import redHeel from "@/assets/red-luxury-heel.jpg";
import { fetchProducts } from "@/lib/products";
import { SectionTitle, SiteLayout } from "@/components/storefront";
import { formatPhone, useStore } from "@/lib/store-settings";
import { StoreHero, CategorySlider, ProductSlider, Reveal } from "@/components/storefront-sliders";
import { Button } from "@/components/ui/button";
import { HomeEdits } from "@/components/home-edits";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "R.Z Shoes — Ladies Footwear in Pakistan" },
    { name: "description", content: "Shop premium ladies heels, sandals, pumps and flats from R.Z Shoes with cash on delivery across Pakistan." },
    { property: "og:title", content: "R.Z Shoes — Walk With Confidence" },
    { property: "og:description", content: "Premium ladies footwear, fast delivery and cash on delivery across Pakistan." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: () => fetchProducts(),
  component: HomePage,
});

const benefits = [
  [PackageCheck, "CASH ON DELIVERY", "All Over Pakistan"], [Truck, "FAST DELIVERY", "1–3 Working Days"],
  [RefreshCw, "EASY EXCHANGE", "7 Days Exchange Policy"], [BadgeCheck, "PREMIUM QUALITY", "100% Original Product"],
  [Headphones, "CUSTOMER SUPPORT", "+92-370-01800-95"],
] as const;

function HomePage() {
  const products = Route.useLoaderData();
  const store = useStore();
  const strip = benefits.map((b) => (b[1] === "CUSTOMER SUPPORT" ? ([b[0], b[1], formatPhone(store.contact_number)] as const) : b));
  return <SiteLayout>
    <StoreHero />

    <section className="border-b border-border bg-card"><div className="section-shell grid grid-cols-2 divide-x divide-border py-5 md:grid-cols-5">{strip.map(([Icon, title, text]) => <div key={title} className="flex items-center gap-3 px-3 py-3 md:justify-center"><Icon className="size-7 shrink-0 text-primary" /><div><h3 className="font-sans text-[.62rem] font-bold">{title}</h3><p className="mt-1 text-[.55rem] text-muted-foreground">{text}</p></div></div>)}</div></section>

    <section className="section-shell py-12 md:py-16"><Reveal><SectionTitle>SHOP BY CATEGORY</SectionTitle><CategorySlider /></Reveal></section>

    <section className="border-y border-border bg-card/40 py-12 md:py-16"><Reveal className="section-shell"><div className="relative mb-6"><SectionTitle>FEATURED PRODUCTS</SectionTitle><Button asChild variant="outline" className="mx-auto mb-7 flex w-fit rounded-none border-primary text-xs text-primary sm:absolute sm:right-0 sm:top-1"><Link to="/shop">VIEW ALL</Link></Button></div><ProductSlider items={products} /></Reveal></section>

    <Reveal className="section-shell grid gap-6 py-12 md:py-16 lg:grid-cols-[1fr_.72fr_1fr]">
      <Promo image={redHeel} title="UP TO 30% OFF" copy="On selected items" to="/sale" />
      <div className="flex flex-col justify-center border border-border bg-card p-7">{benefits.slice(0, 4).map(([Icon, t, c]) => <div key={t} className="flex items-center gap-3 border-b border-border py-3 last:border-0"><Icon className="size-6 text-primary"/><div><h3 className="font-sans text-[.65rem] font-bold text-primary">{t}</h3><p className="text-[.58rem] text-muted-foreground">{c}</p></div></div>)}</div>
      <Promo image={goldHeel} title="NEW COLLECTION 2026" copy="Step into luxury" to="/new-arrivals" />
    </Reveal>

    <HomeEdits products={products} />

    <section className="border-y border-border bg-card py-12"><Reveal className="section-shell"><SectionTitle>WHAT OUR CUSTOMERS SAY</SectionTitle><div className="grid gap-5 md:grid-cols-3">{[["Sana Khan", "The quality was great and the delivery arrived on time. Highly recommended!"], ["Ayesha Malik", "The heel looked exactly like the picture. R.Z Shoes is my favorite store now!"], ["Hina Shehzadi", "Excellent service and original products. Keep it up R.Z Shoes!"]].map(([name, quote]) => <blockquote key={name} className="border border-border p-6 text-center"><div className="text-primary">★★★★★</div><p className="my-4 text-xs leading-6 text-muted-foreground">“{quote}”</p><cite className="text-xs not-italic text-primary">{name}</cite></blockquote>)}</div></Reveal></section>

    <section className="section-shell py-12"><SectionTitle>VISIT OUR STORE</SectionTitle><div className="grid overflow-hidden border border-border md:grid-cols-2"><img src={blackHeel} alt="R.Z Shoes collection" width={1024} height={1024} loading="lazy" className="h-80 w-full object-cover"/><div className="flex flex-col justify-center bg-card p-7 sm:p-10"><h3 className="text-3xl text-primary">R.Z SHOES</h3><p className="mt-5 flex gap-3 text-sm text-muted-foreground"><MapPin className="size-5 shrink-0 text-primary"/>{store.store_address}</p><p className="mt-4 flex gap-3 text-sm text-muted-foreground"><Clock3 className="size-5 shrink-0 text-primary"/>Mon – Sun, 10:00 AM – 10:00 PM</p><a href={`mailto:${store.contact_email}`} className="mt-4 flex gap-3 text-sm text-muted-foreground"><Mail className="size-5 shrink-0 text-primary"/>{store.contact_email}</a><a href="https://maps.google.com/?q=Khajoor+Wali+Gali+Narowal" target="_blank" rel="noreferrer" className="mt-6 w-fit border border-primary px-5 py-3 text-xs font-bold text-primary">GET DIRECTIONS</a></div></div></section>

    <section className="border-y border-border bg-card"><form className="section-shell grid items-center gap-5 py-7 md:grid-cols-[1fr_1.2fr]" onSubmit={e => e.preventDefault()}><div><h2 className="text-xl text-primary">SUBSCRIBE TO OUR NEWSLETTER</h2><p className="text-xs text-muted-foreground">Exclusive deals and new arrivals directly in your inbox.</p></div><div className="grid grid-cols-[minmax(0,1fr)_auto]"><input type="email" required maxLength={255} placeholder="Enter your email" aria-label="Email address" className="min-w-0 border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"/><Button className="h-auto rounded-none px-5 text-xs font-bold">SUBSCRIBE</Button></div></form></section>
  </SiteLayout>;
}

function Promo({ image, title, copy, to }: { image: string; title: string; copy: string; to: "/sale" | "/new-arrivals" }) {
  return <div className="promo-panel group relative min-h-72 overflow-hidden border border-border"><img src={image} alt="" width={1024} height={1024} loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-105"/><div className="absolute inset-0 bg-promo-overlay"/><div className="relative flex h-full flex-col items-start justify-end p-7"><p className="font-display text-4xl text-primary">{title}</p><p className="mb-5 text-sm uppercase text-foreground">{copy}</p><Button asChild className="rounded-none px-4 py-2 text-[.62rem] font-bold"><Link to={to}>SHOP NOW</Link></Button></div></div>;
}