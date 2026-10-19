import { supabase } from "@/integrations/supabase/client";
import type { Product } from "@/lib/catalog";

/** Shown when a product has no image yet. */
export const PLACEHOLDER_IMAGE = "/placeholder.svg";

/** The shape returned by the storefront query below. */
export type ProductRow = {
  sku: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  sale_price: number | null;
  is_new: boolean;
  is_best_seller: boolean;
  sizes: string[];
  stock_quantity: number;
  categories: { name: string } | null;
  product_images: { image_url: string; sort_order: number }[];
};

/** Turns a database row into the Product the storefront components use. */
export function mapProductRow(row: ProductRow): Product {
  const onSale = row.sale_price !== null && row.sale_price < row.price;
  const cover = [...row.product_images].sort((a, b) => a.sort_order - b.sort_order)[0];
  const badge: Product["badge"] = onSale ? "SALE" : row.is_best_seller ? "BEST SELLER" : row.is_new ? "NEW" : undefined;

  return {
    id: row.sku,
    slug: row.slug,
    name: row.name,
    category: row.categories?.name ?? "Footwear",
    ...(row.description.trim() ? { description: row.description.trim() } : {}),
    price: onSale ? (row.sale_price as number) : row.price,
    ...(onSale ? { oldPrice: row.price } : {}),
    image: cover?.image_url ?? PLACEHOLDER_IMAGE,
    ...(badge ? { badge } : {}),
    isNew: row.is_new,
    isBestSeller: row.is_best_seller,
    onSale,
    sizes: row.sizes ?? [],
    stock: row.stock_quantity ?? 0,
  };
}

/** Address of a product page, e.g. "/product/crystal-party-heel". */
export function productPath(product: Pick<Product, "slug">): string {
  return `/product/${product.slug}`;
}

export type ProductLookup =
  | { kind: "found"; product: Product }
  | { kind: "redirect"; slug: string }
  | { kind: "missing" };

/**
 * Resolves the last part of a /product/... address.
 *  - exact slug            -> found
 *  - old SKU link (RZ-101) or a differently-cased slug -> redirect to the real slug
 *  - anything else         -> missing
 */
export function lookupProduct(products: Product[], param: string): ProductLookup {
  const exact = products.find((product) => product.slug === param);
  if (exact) return { kind: "found", product: exact };
  const key = param.toLowerCase();
  const alias = products.find((product) => product.slug === key || product.id.toLowerCase() === key);
  return alias ? { kind: "redirect", slug: alias.slug } : { kind: "missing" };
}

/**
 * All published products, newest first (ties broken by SKU).
 * `is_published = true` is applied explicitly: when an admin is signed in, the
 * database also lets them read drafts, and the public pages must never show those.
 */
export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select("sku, slug, name, description, price, sale_price, is_new, is_best_seller, sizes, stock_quantity, categories(name), product_images(image_url, sort_order)")
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .order("sku", { ascending: true })
    .order("sort_order", { referencedTable: "product_images", ascending: true });

  if (error) {
    console.error("[products] load failed", error);
    throw new Error(`Could not load products: ${error.message}`);
  }
  return (data ?? []).map(mapProductRow);
}
