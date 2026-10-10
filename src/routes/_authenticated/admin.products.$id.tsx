import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { adminProductQuery, categoriesQuery } from "@/lib/admin-products";
import { ProductForm } from "@/components/admin-product-form";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/products/$id")({
  loader: ({ context, params }) => Promise.all([
    context.queryClient.ensureQueryData(categoriesQuery),
    context.queryClient.ensureQueryData(adminProductQuery(params.id)),
  ]),
  component: EditProduct,
});

function EditProduct() {
  const { id } = Route.useParams();
  const { data: product } = useSuspenseQuery(adminProductQuery(id));
  if (!product) return <div className="py-20 text-center"><p className="text-muted-foreground">Product not found.</p><Button asChild className="mt-4"><Link to="/admin">Back to products</Link></Button></div>;
  return <ProductForm key={product.id} product={product} />;
}
