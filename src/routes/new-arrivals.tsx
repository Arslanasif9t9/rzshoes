import { createFileRoute } from "@tanstack/react-router";
import { CatalogPage } from "@/components/catalog-page";
import { fetchProducts } from "@/lib/products";
export const Route = createFileRoute("/new-arrivals")({ head: () => ({ meta: [{ title: "New Arrivals — R.Z Shoes" }, { name: "description", content: "Explore the newest ladies footwear arrivals at R.Z Shoes." }, { property: "og:title", content: "New Arrivals — R.Z Shoes" }, { property: "og:description", content: "Fresh styles, premium finish and the newest R.Z Shoes collection." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), loader: () => fetchProducts(), component: NewArrivalsPage });
function NewArrivalsPage() { const products = Route.useLoaderData(); return <CatalogPage products={products} eyebrow="JUST LANDED" title="New Arrivals" copy="Fresh silhouettes and polished details, selected for your next confident step." filter={p => p.isNew} />; }
