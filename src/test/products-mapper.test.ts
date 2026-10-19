import { describe, expect, it } from "vitest";

import { PLACEHOLDER_IMAGE, mapProductRow, type ProductRow } from "@/lib/products";

const base: ProductRow = {
  sku: "RZ-101",
  slug: "crystal-party-heel",
  name: "Crystal Party Heel",
  description: "",
  price: 2950,
  sale_price: null,
  is_new: false,
  is_best_seller: false,
  sizes: ["38", "39"],
  stock_quantity: 4,
  categories: { name: "Heels" },
  product_images: [{ image_url: "/products/gold-crystal-heel.jpg", sort_order: 0 }],
};

describe("mapProductRow", () => {
  it("maps a regular product", () => {
    expect(mapProductRow(base)).toEqual({
      id: "RZ-101",
      slug: "crystal-party-heel",
      name: "Crystal Party Heel",
      category: "Heels",
      price: 2950,
      image: "/products/gold-crystal-heel.jpg",
      isNew: false,
      isBestSeller: false,
      onSale: false,
      sizes: ["38", "39"],
      stock: 4,
    });
  });

  it("passes through a non-empty description and drops a blank one", () => {
    expect(mapProductRow({ ...base, description: "Hand-finished crystal straps." }).description).toBe("Hand-finished crystal straps.");
    expect(mapProductRow({ ...base, description: "   " }).description).toBeUndefined();
  });

  it("uses the sale price as price and keeps the regular price as oldPrice", () => {
    const product = mapProductRow({ ...base, price: 3400, sale_price: 2850 });
    expect(product.price).toBe(2850);
    expect(product.oldPrice).toBe(3400);
    expect(product.onSale).toBe(true);
    expect(product.badge).toBe("SALE");
  });

  it("ignores a sale price that is not lower than the regular price", () => {
    const product = mapProductRow({ ...base, sale_price: 2950 });
    expect(product.onSale).toBe(false);
    expect(product.price).toBe(2950);
    expect(product.oldPrice).toBeUndefined();
  });

  it("picks the badge in order SALE > BEST SELLER > NEW", () => {
    expect(mapProductRow({ ...base, is_new: true }).badge).toBe("NEW");
    expect(mapProductRow({ ...base, is_new: true, is_best_seller: true }).badge).toBe("BEST SELLER");
    expect(mapProductRow({ ...base, is_new: true, is_best_seller: true, price: 100, sale_price: 50 }).badge).toBe("SALE");
  });

  it("keeps the flags independent of the badge", () => {
    const product = mapProductRow({ ...base, is_new: true, is_best_seller: true, price: 100, sale_price: 50 });
    expect(product.isNew).toBe(true);
    expect(product.isBestSeller).toBe(true);
    expect(product.onSale).toBe(true);
  });

  it("uses the lowest sort_order image as the cover", () => {
    const product = mapProductRow({
      ...base,
      product_images: [
        { image_url: "/b.jpg", sort_order: 2 },
        { image_url: "/a.jpg", sort_order: 0 },
        { image_url: "/c.jpg", sort_order: 1 },
      ],
    });
    expect(product.image).toBe("/a.jpg");
  });

  it("falls back to a placeholder image and a default category", () => {
    const product = mapProductRow({ ...base, product_images: [], categories: null });
    expect(product.image).toBe(PLACEHOLDER_IMAGE);
    expect(product.category).toBe("Footwear");
  });
});
