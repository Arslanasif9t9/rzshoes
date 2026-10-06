import goldHeel from "@/assets/gold-crystal-heel.jpg";
import blackHeel from "@/assets/black-bow-heel.jpg";
import redHeel from "@/assets/red-luxury-heel.jpg";

export type Product = {
  id: string;
  name: string;
  category: "Heels" | "Sandals" | "Pumps" | "Flats" | "Wedges";
  price: number;
  oldPrice?: number;
  image: string;
  badge?: "NEW" | "SALE" | "BEST SELLER";
};

export const products: Product[] = [
  { id: "RZ-101", name: "Crystal Party Heel", category: "Heels", price: 2950, image: goldHeel, badge: "NEW" },
  { id: "RZ-102", name: "Black Bow Heel", category: "Sandals", price: 2650, image: blackHeel, badge: "BEST SELLER" },
  { id: "RZ-103", name: "Golden Chic Sandal", category: "Sandals", price: 2550, image: goldHeel },
  { id: "RZ-104", name: "Noir Bow Block Heel", category: "Pumps", price: 2750, image: blackHeel },
  { id: "RZ-105", name: "Ruby Evening Heel", category: "Heels", price: 2850, oldPrice: 3400, image: redHeel, badge: "SALE" },
  { id: "RZ-106", name: "Champagne Crystal Heel", category: "Wedges", price: 3150, image: goldHeel, badge: "NEW" },
  { id: "RZ-107", name: "Midnight Bow Sandal", category: "Flats", price: 2450, image: blackHeel },
  { id: "RZ-108", name: "Scarlet Luxe Heel", category: "Pumps", price: 2990, oldPrice: 3490, image: redHeel, badge: "SALE" },
];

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