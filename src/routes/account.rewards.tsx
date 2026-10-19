import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Copy, Gift, Share2 } from "lucide-react";
import { toast } from "sonner";
import { customerOrdersQuery } from "@/lib/customer";
import { myCouponsQuery, marketingQuery, myReferralQuery, rewardText, standing, tiersQuery } from "@/lib/rewards";
import { rs } from "@/lib/admin-orders";
import { setCouponCode } from "@/lib/quote";
import { TierBadge } from "@/components/tier-badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/account/rewards")({ component: RewardsTab });

function RewardsTab() {
  const { userId } = Route.useRouteContext();
  const orders = useQuery(customerOrdersQuery(userId));
  const tiers = useQuery(tiersQuery);
  const marketing = useQuery(marketingQuery);
  const referral = useQuery({ ...myReferralQuery, enabled: !!marketing.data?.referral_enabled });
  const coupons = useQuery(myCouponsQuery);
  const delivered = (orders.data ?? []).filter((o) => o.status === "delivered").length;
  const s = standing(tiers.data ?? [], delivered);
  const m = marketing.data;
  const now = Date.now();
  const mine = (coupons.data ?? []).filter((c) => c.is_active && (!c.ends_at || new Date(c.ends_at).getTime() > now));
  const code = referral.data?.code ?? "";
  const shareText = `Shop ladies shoes at R.Z Shoes. Use my code ${code} on your first order to get Rs. ${m?.referral_friend_amount ?? 0} off. ${typeof window !== "undefined" ? window.location.origin : ""}`;

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast.success("Copied"); } catch { toast.error("Could not copy. Please copy it by hand."); }
  }

  return (
    <div className="grid gap-8">
      {m?.loyalty_enabled && (tiers.data?.length ?? 0) > 0 && (
        <section>
          <h2 className="text-2xl text-primary">Badges</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Every delivered order moves you up. You have <b className="text-foreground">{delivered}</b> delivered {delivered === 1 ? "order" : "orders"}.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {tiers.data?.map((t) => {
              const reached = delivered >= t.min_orders;
              return (
                <div key={t.id} className={`border bg-card p-4 ${s.current?.id === t.id ? "border-primary" : "border-border"} ${reached ? "" : "opacity-70"}`}>
                  <TierBadge name={t.name} color={t.color} />
                  <p className="mt-3 text-sm">{rewardText(t)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{reached ? "Unlocked" : `After ${t.min_orders} delivered orders`}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {m?.referral_enabled && (
        <section>
          <h2 className="text-2xl text-primary">Invite a friend</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Your friend gets {rs(m.referral_friend_amount)} off their first order. When it is delivered, you get a {rs(m.referral_reward_amount)} coupon.</p>
          <div className="border border-border bg-card p-5">
            <p className="text-xs text-muted-foreground">Your code</p>
            <p className="mt-1 text-3xl font-medium tracking-widest text-primary">{code || "…"}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="rounded-none text-xs" disabled={!code} onClick={() => void copy(code)}><Copy /> COPY CODE</Button>
              <Button size="sm" className="rounded-none text-xs" disabled={!code} asChild><a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer"><Share2 /> SHARE ON WHATSAPP</a></Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Friends invited: {referral.data?.friends ?? 0} · Rewards earned: {referral.data?.rewarded ?? 0}</p>
          </div>
        </section>
      )}

      <section>
        <h2 className="text-2xl text-primary">My coupons</h2>
        {mine.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No coupons right now. Reward coupons you earn will appear here.</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {mine.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border border-border bg-card p-4">
                <Gift className="size-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1"><p className="font-medium tracking-wider">{c.code}</p><p className="text-xs text-muted-foreground">{c.kind === "percent" ? `${c.value}% off` : c.kind === "fixed" ? `${rs(c.value)} off` : "Free delivery"}{c.note ? ` · ${c.note}` : ""}</p></div>
                <Button size="sm" variant="outline" className="rounded-none text-xs" onClick={() => { setCouponCode(c.code); toast.success("Code added. It will apply at checkout."); }}>USE</Button>
              </div>
            ))}
          </div>
        )}
        {m?.welcome_enabled && <p className="mt-4 border border-primary/40 p-3 text-xs">New here? Your first order gets {rs(m.welcome_amount)} off (orders from {rs(m.welcome_min_order)}).</p>}
      </section>
    </div>
  );
}
