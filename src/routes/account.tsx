import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { claimPendingOrder, customerOrdersQuery } from "@/lib/customer";
import { standing, tiersQuery } from "@/lib/rewards";
import { SiteLayout } from "@/components/storefront";
import { TierBadge } from "@/components/tier-badge";
import { Button } from "@/components/ui/button";

/** Layout for every /account page: sign-in guard, heading, tabs. */
export const Route = createFileRoute("/account")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
    return { userId: data.session.user.id, email: data.session.user.email ?? "" };
  },
  head: () => ({ meta: [{ title: "My Account — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: AccountLayout,
});

const tabs = [
  { to: "/account", label: "Overview", exact: true },
  { to: "/account/orders", label: "My Orders", exact: false },
  { to: "/account/profile", label: "Profile", exact: false },
  { to: "/account/rewards", label: "Rewards", exact: false },
  { to: "/account/support", label: "Support", exact: false },
] as const;

function AccountLayout() {
  const { userId, email } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const orders = useQuery(customerOrdersQuery(userId));
  const tiers = useQuery(tiersQuery);
  const delivered = (orders.data ?? []).filter((o) => o.status === "delivered").length;
  const tier = standing(tiers.data ?? [], delivered).current;

  // An order placed just before signing up (with e-mail confirmation on) is linked the first time the customer is here.
  useEffect(() => {
    void claimPendingOrder().then((ok) => { if (ok) void qc.invalidateQueries({ queryKey: ["customer"] }); });
  }, [qc]);

  async function signOut() {
    await supabase.auth.signOut();
    void qc.clear();
    navigate({ to: "/" });
  }

  return <SiteLayout>
    <div className="section-shell max-w-4xl py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-primary">My Account</h1>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">{email}{tier && <TierBadge name={tier.name} color={tier.color} />}</p>
        </div>
        <Button variant="outline" className="rounded-none text-xs" onClick={signOut}>SIGN OUT</Button>
      </div>
      <nav aria-label="Account sections" className="mt-6 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => <Link key={t.to} to={t.to} activeOptions={{ exact: t.exact }} className="shrink-0 border-b-2 border-transparent px-4 py-3 text-xs font-semibold text-muted-foreground hover:text-primary" activeProps={{ className: "border-primary text-primary" }}>{t.label.toUpperCase()}</Link>)}
        <Link to="/wishlist" className="shrink-0 border-b-2 border-transparent px-4 py-3 text-xs font-semibold text-muted-foreground hover:text-primary">WISHLIST</Link>
      </nav>
      <div className="mt-8"><Outlet /></div>
    </div>
  </SiteLayout>;
}
