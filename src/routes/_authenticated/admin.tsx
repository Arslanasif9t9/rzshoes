import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ExternalLink, LogOut, Package, Plus, Settings } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQuery } from "@/lib/admin-products";
import { Logo } from "@/components/storefront";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(isAdminQuery),
  component: AdminLayout,
});

function AdminLayout() {
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery);
  const navigate = useNavigate();
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }
  if (!isAdmin) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center"><h1 className="text-3xl text-primary">Access denied</h1><p className="text-sm text-muted-foreground">Yeh account admin nahi hai.</p><Button onClick={signOut}>Sign out</Button></main>;
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="section-shell flex min-h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-6"><Logo /><nav className="hidden gap-4 text-xs font-semibold sm:flex">
            <Link to="/admin" activeOptions={{ exact: true }} className="flex items-center gap-1 text-muted-foreground hover:text-primary" activeProps={{ className: "text-primary" }}><Package className="size-4" /> PRODUCTS</Link>
            <Link to="/admin/products/new" className="flex items-center gap-1 text-muted-foreground hover:text-primary" activeProps={{ className: "text-primary" }}><Plus className="size-4" /> ADD PRODUCT</Link>
            <Link to="/admin/settings" className="flex items-center gap-1 text-muted-foreground hover:text-primary" activeProps={{ className: "text-primary" }}><Settings className="size-4" /> SETTINGS</Link>
          </nav></div>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm"><a href="/" target="_blank" rel="noreferrer"><ExternalLink /> <span className="hidden sm:inline">View site</span></a></Button>
            <Button variant="ghost" size="sm" onClick={signOut}><LogOut /> <span className="hidden sm:inline">Sign out</span></Button>
          </div>
        </div>
      </header>
      <main className="section-shell py-8"><Outlet /></main>
    </div>
  );
}
