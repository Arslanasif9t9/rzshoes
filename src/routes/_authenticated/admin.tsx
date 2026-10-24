import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ClipboardList, ExternalLink, LogOut, Megaphone, MessageSquare, Package, Plus, Settings, Users } from "lucide-react";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQuery } from "@/lib/admin-products";
import { pendingOrdersCountQuery } from "@/lib/admin-orders";
import { aiAlertQuery, beep, unreadChatsQuery } from "@/lib/admin-support";
import { Logo } from "@/components/storefront";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(isAdminQuery),
  component: AdminLayout,
});

const navLink = "flex shrink-0 items-center gap-1 whitespace-nowrap text-muted-foreground hover:text-primary";
function AdminNav() {
  const { data: pending } = useQuery(pendingOrdersCountQuery);
  const { data: unread } = useQuery(unreadChatsQuery);
  const { data: alert } = useQuery(aiAlertQuery);
  return <>
    <Link to="/admin" activeOptions={{ exact: true }} className={navLink} activeProps={{ className: "text-primary" }}><Package className="size-4" /> PRODUCTS</Link>
    <Link to="/admin/products/new" className={navLink} activeProps={{ className: "text-primary" }}><Plus className="size-4" /> ADD PRODUCT</Link>
    <Link to="/admin/orders" className={navLink} activeProps={{ className: "text-primary" }}><ClipboardList className="size-4" /> ORDERS{!!pending && <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[10px] leading-4 text-primary-foreground">{pending}</span>}</Link>
    <Link to="/admin/support" className={navLink} activeProps={{ className: "text-primary" }}><MessageSquare className="size-4" /> SUPPORT{!!unread && <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[10px] leading-4 text-primary-foreground">{unread}</span>}{!!alert?.needsHuman && <span className="ml-0.5 rounded-full bg-destructive px-1.5 text-[10px] leading-4 text-white">{alert.needsHuman}</span>}{alert?.down && <span className="ml-0.5 size-2 rounded-full bg-destructive" aria-label="AI is not working" />}</Link>
    <Link to="/admin/customers" className={navLink} activeProps={{ className: "text-primary" }}><Users className="size-4" /> CUSTOMERS</Link>
    <Link to="/admin/marketing" className={navLink} activeProps={{ className: "text-primary" }}><Megaphone className="size-4" /> MARKETING</Link>
    <Link to="/admin/settings" className={navLink} activeProps={{ className: "text-primary" }}><Settings className="size-4" /> SETTINGS</Link>
  </>;
}

function AdminLayout() {
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery);
  const { data: unread } = useQuery(unreadChatsQuery);
  const { data: alert } = useQuery(aiAlertQuery);
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (unread === undefined) return;
    if (prev.current !== null && unread > prev.current) beep();
    prev.current = unread;
  }, [unread]);
  // A chat that needs a person, or the AI breaking, also beeps once.
  const prevAlert = useRef<{ n: number; down: boolean } | null>(null);
  useEffect(() => {
    if (!alert) return;
    const p = prevAlert.current;
    if (p && (alert.needsHuman > p.n || (alert.down && !p.down))) beep();
    prevAlert.current = { n: alert.needsHuman, down: alert.down };
  }, [alert]);
  const navigate = useNavigate();
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }
  if (!isAdmin) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center"><h1 className="text-3xl text-primary">Access denied</h1><p className="text-sm text-muted-foreground">This account does not have admin access.</p><Button onClick={signOut}>Sign out</Button></main>;
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="section-shell flex min-h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-6"><Logo /><nav className="hidden gap-4 text-xs font-semibold sm:flex"><AdminNav /></nav></div>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm"><a href="/" target="_blank" rel="noreferrer"><ExternalLink /> <span className="hidden sm:inline">View site</span></a></Button>
            <Button variant="ghost" size="sm" onClick={signOut}><LogOut /> <span className="hidden sm:inline">Sign out</span></Button>
          </div>
        </div>
        <nav className="section-shell flex gap-5 overflow-x-auto border-t border-border py-2 text-xs font-semibold sm:hidden" aria-label="Admin"><AdminNav /></nav>
      </header>
      {alert?.down && <Link to="/admin/support" role="alert" className="block bg-destructive px-4 py-2 text-center text-xs font-semibold text-white">AI auto-reply is not working. Customers are told our team will reply. Tap here to fix it or answer chats yourself.</Link>}
      <main className="section-shell py-8"><Outlet /></main>
    </div>
  );
}
