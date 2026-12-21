import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductForm from "@/components/admin/store/ProductForm";
import { Notice } from "@/components/admin/ui";
import { getProduct, listProductCategories, listStores } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Edit Product" };

export default async function Page({ params, searchParams }: PageProps<"/admin/store/products/[id]">) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [p, stores, categories] = await Promise.all([getProduct(id), listStores(), listProductCategories()]);
  if (!p) notFound();
  return (
    <div className="space-y-4">
      {saved && <Notice kind="ok">Product saved. You can change it here at any time.</Notice>}
      <ProductForm
        version={p.updated_at}
        id={p.id}
        stores={stores}
        categories={categories}
        api={{ imageFromShop: p.image_source === "api", price: p.current_price, original: p.original_price, currency: p.currency, at: p.price_updated_at, error: p.price_error }}
        initial={{
          product_name: p.product_name,
          slug: p.slug,
          brand: p.brand,
          description: p.description,
          category_id: p.category_id,
          store_id: p.store_id,
          external_id: p.external_id ?? "",
          affiliate_url: p.affiliate_url ?? "",
          product_image_url: p.product_image_url ?? "",
          image_license: p.image_license ?? "",
          current_price: p.current_price?.toString() ?? "",
          original_price: p.original_price?.toString() ?? "",
          availability_status: p.availability_status,
          is_featured: p.is_featured,
          is_active: p.is_active,
        }}
      />
    </div>
  );
}
