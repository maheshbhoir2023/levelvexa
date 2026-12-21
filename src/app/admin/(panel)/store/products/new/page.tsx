import type { Metadata } from "next";
import ProductForm from "@/components/admin/store/ProductForm";
import { listProductCategories, listStores } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Add Product" };

export default async function Page() {
  const [stores, categories] = await Promise.all([listStores(), listProductCategories()]);
  return (
    <ProductForm
      stores={stores}
      categories={categories}
      initial={{
        product_name: "", slug: "", brand: "", description: "", category_id: "", store_id: "", external_id: "", affiliate_url: "",
        product_image_url: "", image_license: "", current_price: "", original_price: "", availability_status: "unknown", is_featured: false, is_active: false,
      }}
    />
  );
}
