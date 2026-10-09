import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage } from "@/components/catalog-page";
import { fetchProducts } from "@/lib/products";
export const Route = createFileRoute("/shop")({ head: () => ({ meta: [{ title: "Shop Ladies Shoes — R.Z Shoes" }, { name: "description", content: "Browse R.Z Shoes heels, sandals, pumps, flats and wedges." }, { property: "og:title", content: "Shop Ladies Shoes — R.Z Shoes" }, { property: "og:description", content: "Discover premium ladies footwear with delivery across Pakistan." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), loader: () => fetchProducts(), component: ShopPage });
function ShopPage() { const products = Route.useLoaderData(); return <CatalogPage products={products} eyebrow="THE COMPLETE COLLECTION" title="Shop All Shoes" copy="Find your perfect pair from our latest collection of elegant, comfortable ladies footwear." />; }
