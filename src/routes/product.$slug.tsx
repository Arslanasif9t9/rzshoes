import { createFileRoute, Link, notFound, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Pause, Play, ShoppingBag, Truck } from 'lucide-react';
import { addProductToBag } from '@/lib/bag-ui';
import { WishlistButton } from '@/components/wishlist-button';
import { openChat } from '@/lib/support';
import { useStore } from '@/lib/store-settings';
import { productWhatsAppUrl } from '@/lib/catalog';
import { fetchProducts, lookupProduct, productPath } from '@/lib/products';
import { SiteLayout, SectionTitle } from '@/components/storefront';
import { ProductSlider, Reveal } from '@/components/storefront-sliders';
import { ProductMotionView } from '@/components/product-motion-view';
import { Button } from '@/components/ui/button';

export const Route = createFileRoute('/product/$slug')({
  loader: async ({ params }) => {
    const products = await fetchProducts();
    const result = lookupProduct(products, params.slug);
    // Old links such as /product/RZ-101 (or a differently-cased address) go to the real page.
    if (result.kind === 'redirect') throw redirect({ to: '/product/$slug', params: { slug: result.slug }, statusCode: 301 });
    if (result.kind === 'missing') throw notFound();
    const { product } = result;
    return { product, related: products.filter(p => p.id !== product.id) };
  },
  head: ({ loaderData }) => {
    const product = loaderData?.product;
    const title = product ? `${product.name} — R.Z Shoes` : 'Product not found — R.Z Shoes';
    const description = product ? `Discover ${product.name}, ${product.category.toLowerCase()} from R.Z Shoes. View the details and order online with cash on delivery.` : 'Explore the R.Z Shoes collection.';
    return { meta: [{ title }, { name: 'description', content: description }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
  },
  component: ProductDetail,
  notFoundComponent: () => <SiteLayout><div className="section-shell py-24 text-center"><h1 className="text-4xl text-primary">Pair not found</h1><Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button></div></SiteLayout>,
});

function ProductDetail() {
  const { product, related } = Route.useLoaderData();
  const [mode, setMode] = useState<'motion' | 'photo'>('motion');
  const [moving, setMoving] = useState(true);
  const [size, setSize] = useState('');
  const [origin, setOrigin] = useState('');
  const navigate = useNavigate();
  const store = useStore();
  const soldOut = product.stock <= 0;
  function addBag(el: Element | null, thenCheckout = false) {
    if (!addProductToBag(product, { size, from: el })) return;
    if (thenCheckout) navigate({ to: '/checkout' });
  }
  useEffect(() => { setOrigin(window.location.origin); setSize(''); }, [product.slug]);
  const enquiry = productWhatsAppUrl(product, { size, number: store.contact_number, ...(origin ? { link: `${origin}${productPath(product)}` } : {}) });
  return <SiteLayout>
    <div className="section-shell py-6"><Link to="/shop" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> THE COLLECTION</Link></div>
    <section className="section-shell grid items-center gap-8 pb-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pb-20">
      <Reveal className="min-w-0">
        <div className="relative">
          {mode === 'motion' ? <ProductMotionView image={product.image} name={product.name} moving={moving} /> : <img src={product.image} alt={product.name} width={1024} height={1024} className="aspect-square w-full object-contain" />}
          {product.badge && <span className="absolute left-4 top-4 bg-primary px-3 py-1 text-[10px] font-bold text-primary-foreground">{product.badge}</span>}
          {mode === 'motion' && <Button variant="outline" size="icon" className="absolute bottom-4 right-4 rounded-full bg-background/80" aria-label={moving ? 'Pause product motion' : 'Play product motion'} title={moving ? 'Pause product motion' : 'Play product motion'} onClick={() => setMoving(!moving)}>{moving ? <Pause /> : <Play />}</Button>}
        </div>
        <div className="mt-4 flex justify-center gap-2" aria-label="Product image view"><Button variant={mode === 'motion' ? 'default' : 'outline'} size="sm" onClick={() => setMode('motion')} aria-pressed={mode === 'motion'}>Motion view</Button><Button variant={mode === 'photo' ? 'default' : 'outline'} size="sm" onClick={() => setMode('photo')} aria-pressed={mode === 'photo'}>Photo</Button></div>
      </Reveal>
      <Reveal className="min-w-0">
        <p className="text-xs font-semibold uppercase text-primary">R.Z SHOES / {product.category}</p>
        <h1 className="mt-4 text-4xl leading-tight sm:text-5xl">{product.name}</h1>
        {product.id && <p className="mt-3 text-xs text-muted-foreground">PRODUCT ID · {product.id}</p>}
        <div className="mt-6 flex items-baseline gap-4"><strong className="text-2xl font-medium text-primary">Rs. {product.price.toLocaleString('en-PK')}</strong>{product.oldPrice && <s className="text-sm text-muted-foreground">Rs. {product.oldPrice.toLocaleString('en-PK')}</s>}</div>
        <p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground">{product.description ?? `A statement pair from the R.Z Shoes ${product.category.toLowerCase()} collection. A closer look at the details, a new favourite for your wardrobe.`}</p>
        {product.sizes.length > 0 && <div className="mt-7 border-t border-border pt-6"><div className="flex items-center justify-between"><p className="text-xs font-semibold">SIZE <span className="font-normal text-muted-foreground">(optional)</span></p><span className="text-[11px] text-muted-foreground">EU sizing</span></div><div className="mt-3 flex flex-wrap gap-2">{product.sizes.map(value => <Button key={value} variant={size === value ? 'default' : 'outline'} className="size-10" aria-pressed={size === value} onClick={() => setSize(size === value ? '' : value)}>{value}</Button>)}</div><p className="mt-3 text-xs text-muted-foreground">Not sure? Skip it. You can pick a size later in your bag, or tell us when we call to confirm.</p></div>}
        {soldOut ? <p className="mt-6 border border-destructive/50 p-3 text-center text-sm text-destructive">Sold out. Save it to your wishlist and check back soon.</p> : product.stock <= 5 && <p className="mt-5 text-xs font-semibold text-destructive">Only {product.stock} left</p>}
        <div className="mt-6 border-t border-border" />
        <Button className="mt-6 h-12 w-full rounded-none text-xs" disabled={soldOut} onClick={(e) => addBag(e.currentTarget)}><ShoppingBag /> {soldOut ? 'SOLD OUT' : 'ADD TO BAG'}</Button>
        <Button variant="outline" className="mt-3 h-12 w-full rounded-none text-xs" disabled={soldOut} onClick={(e) => addBag(e.currentTarget, true)}>BUY NOW</Button>
        <div className="mt-3 flex justify-center"><span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><WishlistButton sku={product.id} name={product.name} className="border border-border" /> Save to wishlist</span></div>
        <p className="mt-4 text-center text-xs text-muted-foreground">Questions about this pair? {store.chat_enabled && <><button type="button" onClick={() => openChat({ topic: "Product question", productSku: product.id, productName: product.name })} className="text-primary underline">Chat with us</button> or </>}<a href={enquiry} target="_blank" rel="noreferrer" className="text-primary underline">WhatsApp</a></p>
        <div className="mt-5 flex flex-wrap gap-5 text-xs text-muted-foreground"><span className="flex items-center gap-2"><Truck className="size-4 text-primary" /> Delivery across Pakistan{store.delivery_estimate ? ` · ${store.delivery_estimate}` : ''}</span><span className="flex items-center gap-2"><Check className="size-4 text-primary" /> Cash on delivery</span></div>
        <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-border pt-6 text-sm"><div><dt className="text-xs text-muted-foreground">Collection</dt><dd className="mt-2">{product.category}</dd></div>{product.id && <div><dt className="text-xs text-muted-foreground">Style reference</dt><dd className="mt-2">{product.id}</dd></div>}</dl>
      </Reveal>
    </section>
    <section className="border-t border-border py-12"><Reveal className="section-shell"><SectionTitle>You May Also Love</SectionTitle><ProductSlider items={related} /></Reveal></section>
  </SiteLayout>;
}