import { createFileRoute } from "@tanstack/react-router";
import { categoriesQuery } from "@/lib/admin-products";
import { ProductForm } from "@/components/admin-product-form";

export const Route = createFileRoute("/_authenticated/admin/products/new")({
  loader: ({ context }) => context.queryClient.ensureQueryData(categoriesQuery),
  component: () => <ProductForm />,
});
