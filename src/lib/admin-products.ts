import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type AdminProduct = Tables<"products"> & {
  categories: { name: string } | null;
  product_images: Tables<"product_images">[];
};

export const isAdminQuery = queryOptions({
  queryKey: ["admin", "is-admin"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return false;
    const { data, error } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
    if (error) throw error;
    return data === true;
  },
});

export const adminProductsQuery = queryOptions({
  queryKey: ["admin", "products"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("products")
      .select("*, categories(name), product_images(*)")
      .order("created_at", { ascending: false })
      .order("sort_order", { referencedTable: "product_images", ascending: true });
    if (error) throw error;
    return data as AdminProduct[];
  },
});

export const adminProductQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "product", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*, categories(name), product_images(*)")
        .eq("id", id)
        .order("sort_order", { referencedTable: "product_images", ascending: true })
        .maybeSingle();
      if (error) throw error;
      return data as AdminProduct | null;
    },
  });

export const categoriesQuery = queryOptions({
  queryKey: ["admin", "categories"],
  queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("*").order("sort_order");
    if (error) throw error;
    return data;
  },
});

export function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Uploads a photo to the product-images bucket and returns its public URL + path. */
export async function uploadProductImage(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `products/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return { image_url: data.publicUrl, storage_path: path };
}

export async function deleteProduct(product: AdminProduct) {
  const paths = product.product_images.map((i) => i.storage_path).filter((p): p is string => !!p);
  const { error: imgErr } = await supabase.from("product_images").delete().eq("product_id", product.id);
  if (imgErr) throw imgErr;
  const { error } = await supabase.from("products").delete().eq("id", product.id);
  if (error) throw error;
  if (paths.length) await supabase.storage.from("product-images").remove(paths);
}
