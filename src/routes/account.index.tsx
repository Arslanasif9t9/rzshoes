import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart, Package, ShoppingBag } from "lucide-react";
import { customerOrdersQuery, customerQuery } from "@/lib/customer";
import { marketingQuery, rewardText, standing, tiersQuery } from "@/lib/rewards";
import { OrderHeader, toTracked } from "@/components/order-details";
import { TierBadge } from "@/components/tier-badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/account/")({ component: Overview });

function Overview() {
  const { userId } = Route.useRouteContext();
  const customer = useQuery(customerQuery);
  const orders = useQuery(customerOrdersQuery(userId));
  const tiers = useQuery(tiersQuery);
  const marketing = useQuery(marketingQuery);
  const list = orders.data ?? [];
  const delivered = list.filter((o) => o.status === "delivered").length;
  const active = list.filter((o) => ["pending", "confirmed", "shipped"].includes(o.status)).length;
  const s = standing(tiers.data ?? [], delivered);
  const first = (customer.data?.profile?.full_name ?? "").split(" ")[0];
  const last = list[0];
  const profileEmpty = customer.data?.profile && !customer.data.profile.phone;

  return (
    <div className="grid gap-6">
      <div><h2 className="text-2xl text-primary">{first ? `Welcome back, ${first}` : "Welcome back"}</h2><p className="mt-1 text-sm text-muted-foreground">{active > 0 ? `You have ${active} order${active > 1 ? "s" : ""} on the way.` : "Everything about your orders and rewards is here."}</p></div>

      {marketing.data?.loyalty_enabled && (tiers.data?.length ?? 0) > 0 && (
        <section className="border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg text-primary">Your badge</h3>
            {s.current ? <TierBadge name={s.current.name} color={s.current.color} /> : <span className="text-xs text-muted-foreground">No badge yet</span>}
          </div>
          {s.current && <p className="mt-2 text-sm">{rewardText(s.current)} — applied automatically at checkout.</p>}
          {s.next ? (
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-border"><div className="h-full transition-all duration-700" style={{ width: `${s.progress}%`, background: s.next.color }} /></div>
              <p className="mt-2 text-xs text-muted-foreground">{s.remaining} more delivered {s.remaining === 1 ? "order" : "orders"} to reach <b style={{ color: s.next.color }}>{s.next.name}</b> ({rewardText(s.next)}).</p>
            </div>
          ) : <p className="mt-3 text-xs text-muted-foreground">You have reached the top badge. Thank you for shopping with us.</p>}
          <Link to="/account/rewards" className="mt-3 inline-block text-xs text-primary underline">See all rewards and your referral code</Link>
        </section>
      )}

      {last ? (
        <section className="border border-border bg-card p-5">
          <h3 className="mb-3 text-lg text-primary">Latest order</h3>
          <OrderHeader order={toTracked(last)} />
          <Button asChild variant="outline" size="sm" className="mt-4 rounded-none text-xs"><Link to="/account/orders">VIEW ALL ORDERS</Link></Button>
        </section>
      ) : (
        <section className="border border-border bg-card p-5 text-sm text-muted-foreground"><p>You have no orders on this account yet.</p><p className="mt-1">Ordered before without signing in? Add that order in <Link to="/account/orders" className="text-primary underline">My Orders</Link>.</p></section>
      )}

      {profileEmpty && <section className="border border-primary/40 p-4 text-sm">Save your phone and address once, and checkout fills itself in. <Link to="/account/profile" className="text-primary underline">Complete your profile</Link></section>}

      <div className="grid gap-3 sm:grid-cols-3">
        {[[ShoppingBag, "Keep shopping", "/shop"], [Heart, "My wishlist", "/wishlist"], [Package, "Track an order", "/track"]].map(([Icon, label, to]) => {
          const I = Icon as typeof Heart;
          return <Link key={label as string} to={to as "/shop"} className="flex items-center gap-3 border border-border bg-card p-4 text-sm hover:border-primary"><I className="size-5 text-primary" />{label as string}</Link>;
        })}
      </div>
    </div>
  );
}
