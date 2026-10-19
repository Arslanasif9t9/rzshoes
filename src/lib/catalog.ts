import goldHeel from "@/assets/gold-crystal-heel.jpg";
import blackHeel from "@/assets/black-bow-heel.jpg";
import redHeel from "@/assets/red-luxury-heel.jpg";

// A storefront product. `id` is the product SKU (e.g. "RZ-101"); `slug` is the
// readable page address (e.g. "crystal-party-heel" -> /product/crystal-party-heel).
// `price` is the price the customer pays today; when the product is on sale,
// `oldPrice` holds the regular price. Built from database rows in lib/products.ts.
export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  oldPrice?: number;
  image: string;
  badge?: "NEW" | "SALE" | "BEST SELLER";
  isNew: boolean;
  isBestSeller: boolean;
  onSale: boolean;
  /** Sizes the admin enabled for this product (optional for the customer to choose). */
  sizes: string[];
  /** Pairs in stock. 0 = sold out. */
  stock: number;
};

export const categories = [
  { name: "Heels", image: blackHeel },
  { name: "Sandals", image: goldHeel },
  { name: "Pumps", image: blackHeel },
  { name: "Flats", image: goldHeel },
  { name: "Wedges", image: redHeel },
  { name: "New Arrivals", image: goldHeel },
  { name: "Sale", image: redHeel },
];

/** Fallback only. The live number is edited by the admin (Settings) and read through useStore(). */
export const whatsappNumber = "923700180095";

/**
 * WhatsApp link with a prepared order message: product name, product ID (SKU) and
 * price, plus (when given) the customer's chosen size and the product page link.
 */
export function productWhatsAppUrl(product: Product, options: { size?: string; link?: string; number?: string } = {}) {
  const lines = [`Assalam-o-Alaikum, I want to order ${product.name} (${product.id}) for Rs. ${product.price.toLocaleString("en-PK")}.`];
  if (options.size) lines.push(`Preferred size: EU ${options.size}. Please confirm availability.`);
  if (options.link) lines.push(`Product link: ${options.link}`);
  return `https://wa.me/${options.number ?? whatsappNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
}
