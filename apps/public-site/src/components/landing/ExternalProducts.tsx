"use client";

import { useState } from "react";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import type {
  ProductCategoryDto,
  ProductListItemDto,
} from "@repo/shared-schema/v1";
import { ProductCard } from "@repo/ui/product-card";
import { dosageFormCardProps, productHref } from "@/utils/product";

export type ExternalProductsProps = {
  products: ProductListItemDto[];
  categories: ProductCategoryDto[];
};

// Overrides the shared Button's outline look with the site's filter pills.
const pill = "!h-10 !rounded-full !font-sans !text-body-sm !font-medium";
const activePill = "!border-navy-500 !bg-navy-500 !text-white";
const idlePill = "!border-navy-100 !bg-white !text-navy-500/70 hover:!border-navy-200";

// Additional product listings. Every product is fetched
// once on the server; the category pills only filter what is already loaded.
export function ExternalProducts({ products, categories }: ExternalProductsProps) {
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const visibleProducts = categoryId
    ? products.filter((product) => product.categoryId === categoryId)
    : products;

  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-3" role="group" aria-label="Filter by category">
        <Button
          aria-pressed={categoryId === null}
          className={`${pill} ${categoryId === null ? activePill : idlePill}`}
          onClick={() => setCategoryId(null)}
          variant="outline"
        >
          All
        </Button>
        {categories.map((category) => (
          <Button
            aria-pressed={categoryId === category.id}
            className={`${pill} ${categoryId === category.id ? activePill : idlePill}`}
            key={category.id}
            onClick={() => setCategoryId(category.id)}
            variant="outline"
          >
            {category.name}
          </Button>
        ))}
      </div>

      <p className="mt-6 inline-flex items-center gap-2 border-l-2 border-emerald-500 bg-gradient-to-r from-emerald-50 to-transparent py-3 pl-3 pr-16 text-body-sm text-emerald-800">
        <InfoCircleOutlined />
        Additional product information; check local availability independently.
      </p>

      {visibleProducts.length > 0 ? (
        <div className="mt-6 grid grid-cols-4 gap-5 max-lg:grid-cols-2 max-md:grid-cols-1">
          {visibleProducts.map((product) => (
            <ProductCard
              category={product.category?.name ?? "Product"}
              color="blue"
              {...dosageFormCardProps(product.dosageForm)}
              href={productHref(product)}
              imageUrl={product.primaryImageUrl ?? undefined}
              key={product.id}
              name={product.name}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-navy-100 bg-white p-8 text-center text-body-md text-navy-500/70">
          No products found in this category.
        </div>
      )}
    </div>
  );
}
