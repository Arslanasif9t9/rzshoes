import { Link } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Autoplay, EffectFade, Keyboard } from 'swiper/modules';
import type { Swiper as SwiperInstance } from 'swiper';
import { useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, MessageCircle, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductCard } from '@/components/storefront';
import { categories, whatsappNumber, type Product } from '@/lib/catalog';
import blackHero from '@/assets/rz-hero.jpg';
import goldHero from '@/assets/rz-hero-gold.jpg';
import { HeroPhoto } from '@/components/hero-photo';

export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .65 }}>{children}</motion.div>;
}

export function StoreHero() {
  const reduced = useReducedMotion();
  const slider = useRef<SwiperInstance | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const slides = [
    { image: blackHero, alt: 'Black crystal heels on a polished podium', eyebrow: 'NEW COLLECTION 2026', line: 'WALK WITH', accent: 'CONFIDENCE', copy: 'Shine with Style' },
    { image: goldHero, alt: 'Champagne crystal heels from the new collection', eyebrow: 'THE OCCASION EDIT', line: 'STEP INTO', accent: 'ELEGANCE', copy: 'A little sparkle. A lasting impression.' },
  ];
  return <section className="hero-stage relative overflow-hidden border-b border-border" aria-label="R.Z Shoes collections">
    <Swiper className="hero-slider h-full" modules={[A11y, Autoplay, EffectFade, Keyboard]} effect="fade" fadeEffect={{ crossFade: true }} speed={reduced ? 0 : 1000} autoplay={reduced ? false : { delay: 6500, disableOnInteraction: true, pauseOnMouseEnter: true }} keyboard={{ enabled: true, onlyInViewport: true }} onSwiper={instance => { slider.current = instance; }} onSlideChange={instance => setActive(instance.activeIndex)}>
      {slides.map((slide, index) => <SwiperSlide key={slide.eyebrow}>
        <HeroPhoto image={slide.image} alt={slide.alt} active={active === index} moving={!paused} priority={index === 0} />
        <div className="hero-scrim absolute inset-0" />
        <div className="section-shell hero-content">
          <motion.div className="w-full max-w-[560px] text-center md:text-left" initial={false} animate={{ opacity: active === index ? 1 : 0, y: active === index ? 0 : 15 }} transition={{ duration: reduced ? 0 : .7, delay: .12 }}>
            <p className="mb-4 text-xs font-semibold text-primary">♛ &nbsp; {slide.eyebrow}</p>
            <p className="mb-3 font-display text-2xl text-foreground">R.Z Shoes</p>
            <h1 className="hero-title">{slide.line}<br /><span className="text-primary">{slide.accent}</span></h1>
            <p className="mt-4 font-display text-2xl italic md:text-4xl">{slide.copy}</p>
            <p className="mx-auto mt-5 max-w-[355px] text-sm leading-6 text-foreground/75 md:mx-0">Pakistan ki latest ladies heels, sandals aur stylish footwear. Behtareen quality, affordable prices aur fast delivery.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3 md:justify-start">
              <Button asChild className="h-11 rounded-none px-6 text-xs"><Link to="/shop">SHOP NOW <ArrowRight /></Link></Button>
              <Button asChild variant="outline" className="h-11 rounded-none border-primary bg-background/30 px-5 text-xs"><a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">ORDER ON WHATSAPP <MessageCircle /></a></Button>
            </div>
          </motion.div>
        </div>
      </SwiperSlide>)}
    </Swiper>
    <div className="hero-controls section-shell flex items-center justify-between">
      <div className="flex items-center gap-2">{slides.map((slide, index) => <Button key={slide.eyebrow} variant="ghost" size="icon" className="h-8 w-auto rounded-none px-1 hover:bg-transparent" aria-label={`Show collection ${index + 1}`} aria-pressed={active === index} onClick={() => slider.current?.slideTo(index)}><span className="hero-progress" data-active={active === index} /></Button>)}<span className="ml-3 text-[10px] text-foreground/65">0{active + 1} / 02</span></div>
      <div className="flex gap-2">
        <Button variant="ghost" size="icon" aria-label={paused ? 'Play collections' : 'Pause collections'} title={paused ? 'Play collections' : 'Pause collections'} onClick={() => { if (paused) slider.current?.autoplay.start(); else slider.current?.autoplay.stop(); setPaused(!paused); }}>{paused ? <Play /> : <Pause />}</Button>
        <Button variant="outline" size="icon" className="rounded-full border-foreground/30 bg-background/40" aria-label="Previous collection" title="Previous collection" onClick={() => slider.current?.slideTo(active === 0 ? 1 : 0)}><ArrowLeft /></Button>
        <Button variant="outline" size="icon" className="rounded-full border-foreground/30 bg-background/40" aria-label="Next collection" title="Next collection" onClick={() => slider.current?.slideTo(active === 0 ? 1 : 0)}><ArrowRight /></Button>
      </div>
    </div>
  </section>;
}

export function CategorySlider() {
  return <Swiper modules={[A11y]} slidesPerView={2.8} spaceBetween={18} breakpoints={{ 640: { slidesPerView: 4.5 }, 1024: { slidesPerView: 7, spaceBetween: 28 } }}>
    {categories.map(category => <SwiperSlide key={category.name}><Link to="/shop" search={{ category: category.name }} className="category-link block py-2 text-center"><img src={category.image} alt={`${category.name} footwear`} width={240} height={240} loading="lazy" className="mx-auto aspect-square w-28 rounded-full border border-primary object-cover p-1.5" /><p className="mt-4 text-xs font-semibold">{category.name.toUpperCase()}</p></Link></SwiperSlide>)}
  </Swiper>;
}

export function ProductSlider({ items }: { items: Product[] }) {
  const slider = useRef<SwiperInstance | null>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  return <><Swiper className="collection-slider" modules={[A11y]} onSwiper={instance => { slider.current = instance; }} onSlideChange={instance => { setAtStart(instance.isBeginning); setAtEnd(instance.isEnd); }} slidesPerView={2} spaceBetween={12} breakpoints={{ 640: { slidesPerView: 3, spaceBetween: 18 }, 1024: { slidesPerView: 4, spaceBetween: 22 }, 1536: { slidesPerView: 5, spaceBetween: 24 } }}>{items.map(product => <SwiperSlide key={product.id}><ProductCard product={product} /></SwiperSlide>)}</Swiper><div className="mt-7 flex justify-center gap-3"><Button variant="outline" size="icon" className="rounded-full" aria-label="Previous products" title="Previous products" disabled={atStart} onClick={() => slider.current?.slidePrev()}><ArrowLeft /></Button><Button variant="outline" size="icon" className="rounded-full" aria-label="Next products" title="Next products" disabled={atEnd} onClick={() => slider.current?.slideNext()}><ArrowRight /></Button></div></>;
}
