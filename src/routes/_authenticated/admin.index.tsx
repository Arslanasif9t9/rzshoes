import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminProductsQuery, deleteProduct, type AdminProduct } from "@/lib/admin-products";
import { PLACEHOLDER_IMAGE } from "@/lib/products";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/admin/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminProductsQuery),
  component: ProductsAdmin,
});

function ProductsAdmin() {
  const { data: products } = useSuspenseQuery(adminProductsQuery);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const list = useMemo(() => products.filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase())), [products, q]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });

  async function togglePublish(p: AdminProduct) {
    const { error } = await supabase.from("products").update({ is_published: !p.is_published }).eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success(p.is_published ? "Product hidden" : "Product published");
    refresh();
  }
  async function remove(p: AdminProduct) {
    try { await deleteProduct(p); toast.success("Product deleted"); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  }

  const stats = [["Total", products.length], ["Published", products.filter((p) => p.is_published).length], ["Drafts", products.filter((p) => !p.is_published).length], ["Out of stock", products.filter((p) => p.stock_quantity <= 0).length]] as const;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl text-primary">Products</h1><p className="text-sm text-muted-foreground">Add, edit, hide or delete shoes.</p></div>
        <Button asChild><Link to="/admin/products/new"><Plus /> Add product</Link></Button>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([l, v]) => <div key={l} className="border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 text-2xl text-primary">{v}</p></div>)}</div>
      <div className="relative mt-6 max-w-sm"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search name or SKU" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="mt-4 divide-y divide-border border border-border bg-card">
        {list.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No products found.</p>}
        {list.map((p) => {
          const img = p.product_images[0]?.image_url ?? PLACEHOLDER_IMAGE;
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-4 p-3 sm:flex-nowrap">
              <img src={img} alt={p.name} className="size-16 shrink-0 bg-background object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">{p.sku} · {p.categories?.name ?? "No category"} · Stock {p.stock_quantity}</p>
                <p className="text-sm text-primary">Rs. {(p.sale_price ?? p.price).toLocaleString("en-PK")}{p.sale_price != null && <s className="ml-2 text-xs text-muted-foreground">Rs. {p.price.toLocaleString("en-PK")}</s>}</p>
              </div>
              <span className={`shrink-0 border px-2 py-1 text-[10px] font-bold ${p.is_published ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>{p.is_published ? "LIVE" : "DRAFT"}</span>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="icon" title={p.is_published ? "Hide" : "Publish"} aria-label={p.is_published ? "Hide" : "Publish"} onClick={() => togglePublish(p)}>{p.is_published ? <EyeOff /> : <Eye />}</Button>
                <Button asChild variant="ghost" size="icon" title="Edit" aria-label="Edit"><Link to="/admin/products/$id" params={{ id: p.id }}><Pencil /></Link></Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="ghost" size="icon" title="Delete" aria-label="Delete" className="text-destructive"><Trash2 /></Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Delete {p.name}?</AlertDialogTitle><AlertDialogDescription>Product and its photos will be permanently removed.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => remove(p)}>Delete</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
