import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useMemo } from "react";
import { PageIntro, ProductGrid, SiteLayout } from "@/components/storefront";
import { Input } from "@/components/ui/input";
import { fetchProducts } from "@/lib/products";

export const Route = createFileRoute("/search")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { q?: string | undefined } => ({ q: typeof s["q"] === "string" ? s["q"].slice(0, 80) : undefined }),
  head: () => ({ meta: [{ title: "Search — R.Z Shoes" }, { name: "robots", content: "noindex" }] }),
  component: SearchPage,
});

function SearchPage() {
  const { q = "" } = Route.useSearch();
  const navigate = useNavigate();
  const products = useQuery({ queryKey: ["products", "published"], queryFn: fetchProducts });
  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length || !products.data) return [];
    return products.data.filter((p) => {
      const hay = `${p.name} ${p.id} ${p.category} ${p.description ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [q, products.data]);

  return <SiteLayout>
    <PageIntro eyebrow="FIND YOUR PAIR" title="Search" copy="Search by name, product ID or category, for example heels, sandals or RZ-101." />
    <section className="section-shell py-10">
      <div className="relative mx-auto max-w-xl">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus className="h-12 pl-10" placeholder="Search shoes…" aria-label="Search shoes" value={q}
          onChange={(e) => navigate({ to: "/search", search: { q: e.target.value || undefined }, replace: true })} />
      </div>
      <div className="mt-8">
        {products.isLoading && <p className="text-center text-sm text-muted-foreground">Loading…</p>}
        {products.isError && <p className="text-center text-sm text-destructive">We could not load the products. Please refresh the page.</p>}
        {!q.trim() && !products.isLoading && <p className="text-center text-sm text-muted-foreground">Type a name, product ID or category to begin.</p>}
        {q.trim() && products.data && results.length === 0 && <p className="text-center text-sm text-muted-foreground">No pairs found for “{q}”. Try another word.</p>}
        {results.length > 0 && <><p className="mb-4 text-xs text-muted-foreground">{results.length} {results.length === 1 ? "pair" : "pairs"} found</p><ProductGrid items={results} /></>}
      </div>
    </section>
  </SiteLayout>;
}
