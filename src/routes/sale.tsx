import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage } from "@/components/catalog-page";
import { fetchProducts } from "@/lib/products";
export const Route = createFileRoute("/sale")({ head: () => ({ meta: [{ title: "Sale — R.Z Shoes" }, { name: "description", content: "Shop selected R.Z Shoes styles at special prices." }, { property: "og:title", content: "R.Z Shoes Sale" }, { property: "og:description", content: "Special prices on selected premium ladies footwear." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), loader: () => fetchProducts(), component: SalePage });
function SalePage() { const products = Route.useLoaderData(); return <CatalogPage products={products} eyebrow="LIMITED SELECTION" title="Sale" copy="Selected favourites at special prices, available while stocks last." filter={p => p.onSale} />; }
