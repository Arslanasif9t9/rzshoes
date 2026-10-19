import { describe, expect, it } from "vitest";

import { productWhatsAppUrl, whatsappNumber, type Product } from "@/lib/catalog";
import { lookupProduct, productPath } from "@/lib/products";

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: "RZ-105",
    slug: "ruby-evening-heel",
    name: "Ruby Evening Heel",
    category: "Heels",
    price: 2850,
    oldPrice: 3400,
    image: "/products/red-luxury-heel.jpg",
    badge: "SALE",
    isNew: false,
    isBestSeller: false,
    onSale: true,
    sizes: [],
    stock: 5,
    ...overrides,
  };
}

const ruby = makeProduct({});
const crystal = makeProduct({ id: "RZ-101", slug: "crystal-party-heel", name: "Crystal Party Heel", price: 2950 });
const all = [crystal, ruby];

describe("productPath", () => {
  it("builds the readable address from the slug", () => {
    expect(productPath(ruby)).toBe("/product/ruby-evening-heel");
  });
});

describe("lookupProduct", () => {
  it("finds a product by its exact slug", () => {
    expect(lookupProduct(all, "ruby-evening-heel")).toEqual({ kind: "found", product: ruby });
  });

  it("redirects an old SKU link to the slug address", () => {
    expect(lookupProduct(all, "RZ-105")).toEqual({ kind: "redirect", slug: "ruby-evening-heel" });
    expect(lookupProduct(all, "rz-105")).toEqual({ kind: "redirect", slug: "ruby-evening-heel" });
  });

  it("redirects a differently-cased slug to the lowercase slug", () => {
    expect(lookupProduct(all, "Crystal-Party-Heel")).toEqual({ kind: "redirect", slug: "crystal-party-heel" });
  });

  it("reports unknown addresses as missing", () => {
    expect(lookupProduct(all, "no-such-shoe")).toEqual({ kind: "missing" });
    expect(lookupProduct([], "ruby-evening-heel")).toEqual({ kind: "missing" });
  });
});

function messageOf(url: string) {
  const parsed = new URL(url);
  return { origin: parsed.origin, path: parsed.pathname, text: parsed.searchParams.get("text") ?? "" };
}

describe("productWhatsAppUrl", () => {
  it("opens the store number with name, product ID and the price the customer pays", () => {
    const { origin, path, text } = messageOf(productWhatsAppUrl(ruby));
    expect(origin).toBe("https://wa.me");
    expect(path).toBe(`/${whatsappNumber}`);
    expect(text).toContain("Ruby Evening Heel");
    expect(text).toContain("(RZ-105)");
    expect(text).toContain("Rs. 2,850");
    expect(text).not.toContain("3,400");
    expect(text.split("\n")).toHaveLength(1);
  });

  it("adds the chosen size and the product link on their own lines", () => {
    const link = "https://rzshoes.lovable.app/product/ruby-evening-heel";
    const lines = messageOf(productWhatsAppUrl(ruby, { size: "38", link })).text.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("Preferred size: EU 38. Please confirm availability.");
    expect(lines[2]).toBe(`Product link: ${link}`);
  });

  it("adds only the link when no size is chosen", () => {
    const link = "https://rzshoes.lovable.app/product/ruby-evening-heel";
    const text = messageOf(productWhatsAppUrl(ruby, { link })).text;
    expect(text).toContain(`Product link: ${link}`);
    expect(text).not.toContain("Preferred size");
  });
});
