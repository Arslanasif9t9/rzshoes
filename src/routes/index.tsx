import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Headphones, PackageCheck, RefreshCw, ShieldCheck, Truck, MapPin, Clock3, Mail } from "lucide-react";
import heroImage from "@/assets/rz-hero.jpg";
import goldHeel from "@/assets/gold-crystal-heel.jpg";
import blackHeel from "@/assets/black-bow-heel.jpg";
import redHeel from "@/assets/red-luxury-heel.jpg";
import { categories, products, whatsappNumber } from "@/lib/catalog";
import { ProductGrid, SectionTitle, SiteLayout } from "@/components/storefront";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "R.Z Shoes — Ladies Footwear in Pakistan" },
    { name: "description", content: "Shop premium ladies heels, sandals, pumps and flats from R.Z Shoes with cash on delivery across Pakistan." },
    { property: "og:title", content: "R.Z Shoes — Walk With Confidence" },
    { property: "og:description", content: "Premium ladies footwear, fast delivery and cash on delivery across Pakistan." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: HomePage,
});

const benefits = [
  [PackageCheck, "CASH ON DELIVERY", "All Over Pakistan"], [Truck, "FAST DELIVERY", "1–3 Working Days"],
  [RefreshCw, "EASY EXCHANGE", "7 Days Exchange Policy"], [BadgeCheck, "PREMIUM QUALITY", "100% Original Product"],
  [Headphones, "CUSTOMER SUPPORT", "+92-370-01800-95"],
] as const;

function HomePage() {
  return <SiteLayout>
    <section className="relative min-h-[520px] overflow-hidden border-b border-border sm:min-h-[590px]">
      <img src={heroImage} alt="Black crystal heels from the R.Z Shoes new collection" width={1920} height={912} className="absolute inset-0 size-full object-cover object-[68%_center] sm:object-center" />
      <div className="absolute inset-0 bg-hero-overlay" />
      <div className="section-shell relative flex min-h-[520px] items-center py-16 sm:min-h-[590px]">
        <div className="max-w-xl text-center sm:text-left">
          <p className="mb-3 text-xs font-bold text-primary sm:text-sm">♛ &nbsp; NEW COLLECTION 2026</p>
          <h1 className="text-5xl leading-[.85] text-foreground sm:text-7xl lg:text-8xl">WALK WITH<br/><span className="text-primary">CONFIDENCE</span></h1>
          <p className="mt-3 font-display text-3xl italic text-foreground/90 sm:text-4xl">Shine with Style</p>
          <p className="mx-auto mt-5 max-w-md text-sm leading-6 text-muted-foreground sm:mx-0">Pakistan ki latest ladies heels, sandals aur stylish footwear. Behtareen quality, affordable prices aur fast delivery.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 sm:justify-start"><Link to="/shop" className="bg-primary px-6 py-3 text-xs font-bold text-primary-foreground">SHOP NOW →</Link><a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer" className="border border-primary px-6 py-3 text-xs font-bold text-foreground">ORDER ON WHATSAPP ◉</a></div>
        </div>
      </div>
    </section>

    <section className="border-b border-border bg-card"><div className="section-shell grid grid-cols-2 divide-x divide-border py-5 md:grid-cols-5">{benefits.map(([Icon, title, text]) => <div key={title} className="flex items-center gap-3 px-3 py-3 md:justify-center"><Icon className="size-7 shrink-0 text-primary" /><div><h3 className="font-sans text-[.62rem] font-bold">{title}</h3><p className="mt-1 text-[.55rem] text-muted-foreground">{text}</p></div></div>)}</div></section>

    <section className="section-shell py-12"><SectionTitle>SHOP BY CATEGORY</SectionTitle><div className="flex snap-x gap-5 overflow-x-auto pb-3 lg:grid lg:grid-cols-7 lg:overflow-visible">{categories.map(cat => <Link key={cat.name} to="/shop" search={{ category: cat.name }} className="min-w-28 snap-start text-center"><img src={cat.image} alt={`${cat.name} footwear`} width={240} height={240} loading="lazy" className="mx-auto aspect-square w-28 rounded-full border-2 border-primary object-cover p-1" /><p className="mt-3 text-xs font-bold">{cat.name.toUpperCase()}</p></Link>)}</div></section>

    <section className="border-y border-border bg-card/40 py-12"><div className="section-shell"><div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4"><SectionTitle>FEATURED PRODUCTS</SectionTitle><Link to="/shop" className="mb-7 shrink-0 border border-primary px-3 py-2 text-[.58rem] font-bold text-primary">VIEW ALL</Link></div><ProductGrid items={products.slice(0, 5)} /></div></section>

    <section className="section-shell grid gap-4 py-12 lg:grid-cols-[1fr_.72fr_1fr]">
      <Promo image={redHeel} title="UP TO 30% OFF" copy="On selected items" to="/sale" />
      <div className="flex flex-col justify-center border border-border bg-card p-7">{benefits.slice(0, 4).map(([Icon, t, c]) => <div key={t} className="flex items-center gap-3 border-b border-border py-3 last:border-0"><Icon className="size-6 text-primary"/><div><h3 className="font-sans text-[.65rem] font-bold text-primary">{t}</h3><p className="text-[.58rem] text-muted-foreground">{c}</p></div></div>)}</div>
      <Promo image={goldHeel} title="NEW COLLECTION 2026" copy="Step into luxury" to="/new-arrivals" />
    </section>

    <section className="border-y border-border bg-card py-12"><div className="section-shell"><SectionTitle>WHAT OUR CUSTOMERS SAY</SectionTitle><div className="grid gap-5 md:grid-cols-3">{[["Sana Khan", "Quality bohat achi thi. Delivery bhi time par mili. Highly recommended!"], ["Ayesha Malik", "Heel bilkul picture jaisi thi. R.Z Shoes is my favorite store now!"], ["Hina Shehzadi", "Excellent service and original products. Keep it up R.Z Shoes!"]].map(([name, quote]) => <blockquote key={name} className="border border-border p-6 text-center"><div className="text-primary">★★★★★</div><p className="my-4 text-xs leading-6 text-muted-foreground">“{quote}”</p><cite className="text-xs not-italic text-primary">{name}</cite></blockquote>)}</div></div></section>

    <section className="section-shell py-12"><SectionTitle>VISIT OUR STORE</SectionTitle><div className="grid overflow-hidden border border-border md:grid-cols-2"><img src={blackHeel} alt="R.Z Shoes collection" width={1024} height={1024} loading="lazy" className="h-80 w-full object-cover"/><div className="flex flex-col justify-center bg-card p-7 sm:p-10"><h3 className="text-3xl text-primary">R.Z SHOES</h3><p className="mt-5 flex gap-3 text-sm text-muted-foreground"><MapPin className="size-5 shrink-0 text-primary"/>Khajoor Wali Gali, Narowal, Punjab, Pakistan</p><p className="mt-4 flex gap-3 text-sm text-muted-foreground"><Clock3 className="size-5 shrink-0 text-primary"/>Mon – Sun, 10:00 AM – 10:00 PM</p><a href="mailto:rzshoes.pk@gmail.com" className="mt-4 flex gap-3 text-sm text-muted-foreground"><Mail className="size-5 shrink-0 text-primary"/>rzshoes.pk@gmail.com</a><a href="https://maps.google.com/?q=Khajoor+Wali+Gali+Narowal" target="_blank" rel="noreferrer" className="mt-6 w-fit border border-primary px-5 py-3 text-xs font-bold text-primary">GET DIRECTIONS</a></div></div></section>

    <section className="border-y border-border bg-card"><form className="section-shell grid items-center gap-5 py-7 md:grid-cols-[1fr_1.2fr]" onSubmit={e => e.preventDefault()}><div><h2 className="text-xl text-primary">SUBSCRIBE TO OUR NEWSLETTER</h2><p className="text-xs text-muted-foreground">Exclusive deals and new arrivals directly in your inbox.</p></div><div className="grid grid-cols-[minmax(0,1fr)_auto]"><input type="email" required maxLength={255} placeholder="Enter your email" aria-label="Email address" className="min-w-0 border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"/><button className="bg-primary px-5 text-xs font-bold text-primary-foreground">SUBSCRIBE</button></div></form></section>
  </SiteLayout>;
}

function Promo({ image, title, copy, to }: { image: string; title: string; copy: string; to: "/sale" | "/new-arrivals" }) {
  return <div className="relative min-h-72 overflow-hidden border border-border"><img src={image} alt="" width={1024} height={1024} loading="lazy" className="absolute inset-0 size-full object-cover"/><div className="absolute inset-0 bg-promo-overlay"/><div className="relative flex h-full flex-col items-start justify-end p-7"><p className="font-display text-4xl text-primary">{title}</p><p className="mb-5 text-sm uppercase text-foreground">{copy}</p><Link to={to} className="bg-primary px-4 py-2 text-[.62rem] font-bold text-primary-foreground">SHOP NOW</Link></div></div>;
}