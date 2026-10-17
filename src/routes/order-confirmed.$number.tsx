import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { useStore, waUrl } from "@/lib/store-settings";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/order-confirmed/$number")({
  head: () => ({ meta: [{ title: "Order Confirmed — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: Confirmed,
});

function Confirmed() {
  const { number } = Route.useParams();
  const store = useStore();
  const ok = /^RZ\d{3,}$/.test(number);
  const wa = waUrl(store.contact_number, `Assalam-o-Alaikum! I placed an order on R.Z Shoes. Order number: ${number}`);
  return <SiteLayout>
    <div className="section-shell py-20 text-center">
      {ok ? <>
        <CheckCircle2 className="mx-auto size-12 text-primary" />
        <h1 className="mt-4 text-4xl text-primary">Thank you! Your order is placed</h1>
        <p className="mt-6 text-xs text-muted-foreground">ORDER NUMBER</p>
        <p className="mt-1 text-4xl font-medium">{number}</p>
        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-muted-foreground">We will call or message you shortly to confirm your order. Payment is cash on delivery. Please keep your order number safe.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild className="h-12 rounded-none text-xs"><Link to="/track" search={{ number }}>TRACK YOUR ORDER</Link></Button>
          <Button asChild variant="outline" className="h-12 rounded-none text-xs"><Link to="/shop">CONTINUE SHOPPING</Link></Button>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">Need help? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline"><MessageCircle className="size-3.5" /> Message us on WhatsApp</a></p>
      </> : <>
        <h1 className="text-4xl text-primary">Order not found</h1>
        <Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button>
      </>}
    </div>
  </SiteLayout>;
}
