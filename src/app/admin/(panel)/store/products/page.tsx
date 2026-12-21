import type { Metadata } from "next";
import ProductTable from "@/components/admin/store/ProductTable";
import { listProducts } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Manage Products" };

export default async function Page() {
  const rows = (await listProducts()).map(({ id, product_name, slug, brand, category, store_name, current_price, currency, priceShown, is_active, is_featured, hidden }) => ({
    id, product_name, slug, brand, category, store_name, current_price, currency, priceShown, is_active, is_featured, hidden,
  }));
  return <ProductTable rows={rows} />;
}
