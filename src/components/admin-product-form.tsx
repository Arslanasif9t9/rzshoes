import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { categoriesQuery, slugify, uploadProductImage, type AdminProduct } from "@/lib/admin-products";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

type Img = { id?: string; image_url: string; storage_path: string | null };
const SIZES = ["35", "36", "37", "38", "39", "40", "41", "42"];

export function ProductForm({ product }: { product?: AdminProduct }) {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    slug: product?.slug ?? "",
    description: product?.description ?? "",
    category_id: product?.category_id ?? categories[0]?.id ?? "",
    price: product ? String(product.price) : "",
    sale_price: product?.sale_price != null ? String(product.sale_price) : "",
    stock_quantity: product ? String(product.stock_quantity) : "10",
    colors: product?.colors.join(", ") ?? "",
  });
  const [sizes, setSizes] = useState<string[]>(product?.sizes ?? ["36", "37", "38", "39", "40", "41"]);
  const [flags, setFlags] = useState({
    is_published: product?.is_published ?? true,
    is_featured: product?.is_featured ?? false,
    is_new: product?.is_new ?? true,
    is_best_seller: product?.is_best_seller ?? false,
  });
  const [images, setImages] = useState<Img[]>(product?.product_images.map((i) => ({ id: i.id, image_url: i.image_url, storage_path: i.storage_path })) ?? []);
  const [removed, setRemoved] = useState<Img[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) { toast.error(`${file.name} is not an image`); continue; }
        if (file.size > 5 * 1024 * 1024) { toast.error(`${file.name} is larger than 5MB`); continue; }
        const up = await uploadProductImage(file);
        setImages((s) => [...s, up]);
      }
    } catch (e) { toast.error((e as Error).message); }
    setUploading(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const price = Number(f.price);
    const sale = f.sale_price.trim() ? Number(f.sale_price) : null;
    const stock = Number(f.stock_quantity || 0);
    const slug = slugify(f.slug || f.name);
    if (!f.name.trim() || !f.sku.trim() || !slug) { toast.error("Name and SKU are required"); return; }
    if (!Number.isInteger(price) || price <= 0) { toast.error("Price must be a whole number above 0"); return; }
    if (sale !== null && (!Number.isInteger(sale) || sale <= 0 || sale >= price)) { toast.error("Sale price must be lower than price"); return; }
    if (!Number.isInteger(stock) || stock < 0) { toast.error("Stock must be 0 or more"); return; }

    setSaving(true);
    const row = {
      name: f.name.trim(), sku: f.sku.trim().toUpperCase(), slug, description: f.description.trim(),
      category_id: f.category_id || null, price, sale_price: sale, stock_quantity: stock,
      sizes, colors: f.colors.split(",").map((c) => c.trim()).filter(Boolean), ...flags,
    };
    try {
      let id = product?.id;
      if (id) {
        const { error } = await supabase.from("products").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("products").insert(row).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const removedIds = removed.map((r) => r.id).filter((x): x is string => !!x);
      if (removedIds.length) {
        const { error } = await supabase.from("product_images").delete().in("id", removedIds);
        if (error) throw error;
        const paths = removed.map((r) => r.storage_path).filter((p): p is string => !!p);
        if (paths.length) await supabase.storage.from("product-images").remove(paths);
      }
      for (const [i, img] of images.entries()) {
        const payload = { product_id: id, image_url: img.image_url, storage_path: img.storage_path, alt_text: row.name, sort_order: i };
        const { error } = img.id
          ? await supabase.from("product_images").update({ sort_order: i, alt_text: row.name }).eq("id", img.id)
          : await supabase.from("product_images").insert(payload);
        if (error) throw error;
      }
      await qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success(product ? "Product updated" : "Product added");
      navigate({ to: "/admin" });
    } catch (err) {
      const msg = (err as { message?: string; code?: string });
      toast.error(msg.code === "23505" ? "SKU or page address already used by another product" : msg.message ?? "Save failed");
    }
    setSaving(false);
  }

  const toggles: [keyof typeof flags, string][] = [["is_published", "Show on website"], ["is_featured", "Featured"], ["is_new", "New arrival"], ["is_best_seller", "Best seller"]];

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/admin" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Products</Link><h1 className="mt-2 text-3xl text-primary">{product ? "Edit product" : "Add product"}</h1></div>
        <Button type="submit" disabled={saving || uploading}>{saving && <Loader2 className="animate-spin" />} {product ? "Save changes" : "Add product"}</Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="space-y-4 border border-border bg-card p-5">
          <div className="space-y-2"><Label htmlFor="name">Product name *</Label><Input id="name" required value={f.name} onChange={set("name")} onBlur={() => !f.slug && setF((s) => ({ ...s, slug: slugify(s.name) }))} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="sku">Product ID / SKU *</Label><Input id="sku" required placeholder="RZ-109" value={f.sku} onChange={set("sku")} /></div>
            <div className="space-y-2"><Label htmlFor="slug">Page address</Label><Input id="slug" placeholder="crystal-party-heel" value={f.slug} onChange={set("slug")} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="desc">Description</Label><Textarea id="desc" rows={5} value={f.description} onChange={set("description")} /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="price">Price (Rs.) *</Label><Input id="price" inputMode="numeric" required value={f.price} onChange={set("price")} /></div>
            <div className="space-y-2"><Label htmlFor="sale">Sale price (Rs.)</Label><Input id="sale" inputMode="numeric" value={f.sale_price} onChange={set("sale_price")} /></div>
            <div className="space-y-2"><Label htmlFor="stock">Stock</Label><Input id="stock" inputMode="numeric" value={f.stock_quantity} onChange={set("stock_quantity")} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="cat">Category</Label>
            <select id="cat" value={f.category_id} onChange={set("category_id")} className="h-9 w-full border border-input bg-background px-3 text-sm">
              <option value="">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-2"><Label>Sizes (EU)</Label><div className="flex flex-wrap gap-2">{SIZES.map((s) => { const on = sizes.includes(s); return <Button key={s} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => setSizes((x) => on ? x.filter((y) => y !== s) : [...x, s].sort())}>{s}</Button>; })}</div></div>
          <div className="space-y-2"><Label htmlFor="colors">Colors (comma separated)</Label><Input id="colors" placeholder="Gold, Black" value={f.colors} onChange={set("colors")} /></div>
        </section>
        <div className="space-y-6">
          <section className="border border-border bg-card p-5">
            <Label>Photos</Label><p className="mt-1 text-xs text-muted-foreground">First photo is the cover. JPG/PNG/WebP, max 5MB.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {images.map((img, i) => (
                <div key={img.image_url} className="group relative aspect-square border border-border bg-background">
                  <img src={img.image_url} alt="" className="size-full object-cover" />
                  {i === 0 && <span className="absolute left-1 top-1 bg-primary px-1 text-[9px] font-bold text-primary-foreground">COVER</span>}
                  <div className="absolute right-1 top-1 flex gap-1">
                    {i > 0 && <button type="button" title="Make cover" aria-label="Make cover" className="bg-background/80 p-1" onClick={() => setImages((s) => [img, ...s.filter((_, j) => j !== i)])}><Star className="size-3" /></button>}
                    <button type="button" title="Remove" aria-label="Remove photo" className="bg-background/80 p-1" onClick={() => { setImages((s) => s.filter((_, j) => j !== i)); if (img.id) setRemoved((r) => [...r, img]); }}><X className="size-3" /></button>
                  </div>
                </div>
              ))}
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-border text-xs text-muted-foreground hover:border-primary hover:text-primary">
                {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}{uploading ? "Uploading" : "Add"}
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
              </label>
            </div>
          </section>
          <section className="space-y-4 border border-border bg-card p-5">
            {toggles.map(([k, l]) => <div key={k} className="flex items-center justify-between"><Label htmlFor={k}>{l}</Label><Switch id={k} checked={flags[k]} onCheckedChange={(v) => setFlags((s) => ({ ...s, [k]: v }))} /></div>)}
          </section>
        </div>
      </div>
    </form>
  );
}
