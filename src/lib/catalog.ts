import goldHeel from "@/assets/gold-crystal-heel.jpg";
import blackHeel from "@/assets/black-bow-heel.jpg";
import redHeel from "@/assets/red-luxury-heel.jpg";

// A storefront product. `id` is the product SKU (e.g. "RZ-101").
// `price` is the price the customer pays today; when the product is on sale,
// `oldPrice` holds the regular price. Built from database rows in lib/products.ts.
export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  image: string;
  badge?: "NEW" | "SALE" | "BEST SELLER";
  isNew: boolean;
  isBestSeller: boolean;
  onSale: boolean;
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

export const whatsappNumber = "923700180095";

export function productWhatsAppUrl(product: Product) {
  const message = `Assalam-o-Alaikum, I want to order ${product.name} (${product.id}) for Rs. ${product.price.toLocaleString("en-PK")}.`;
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
}
