import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { whatsappNumber } from "@/lib/catalog";
import { SiteLayout } from "@/components/storefront";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/order-confirmed/$number")({
  head: () => ({ meta: [{ title: "Order Confirmed — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: Confirmed,
});

function Confirmed() {
  const { number } = Route.useParams();
  const ok = /^RZ\d{3,}$/.test(number);
  const wa = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Assalam o Alaikum! Maine R.Z Shoes se order place kiya hai. Order number: ${number}`)}`;
  return <SiteLayout>
    <div className="section-shell py-20 text-center">
      {ok ? <>
        <CheckCircle2 className="mx-auto size-12 text-primary" />
        <h1 className="mt-4 text-4xl text-primary">Shukriya! Order place ho gaya</h1>
        <p className="mt-6 text-xs text-muted-foreground">ORDER NUMBER</p>
        <p className="mt-1 text-4xl font-medium">{number}</p>
        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-muted-foreground">Hum jald aap se phone ya WhatsApp par order confirm karenge. Payment Cash on Delivery hai. Order number sambhal kar rakhein.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild className="h-12 rounded-none text-xs"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle /> CONFIRM ON WHATSAPP</a></Button>
          <Button asChild variant="outline" className="h-12 rounded-none text-xs"><Link to="/shop">CONTINUE SHOPPING</Link></Button>
        </div>
      </> : <>
        <h1 className="text-4xl text-primary">Order not found</h1>
        <Button asChild className="mt-6"><Link to="/shop">Explore the collection</Link></Button>
      </>}
    </div>
  </SiteLayout>;
}
