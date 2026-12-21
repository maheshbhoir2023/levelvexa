import type { Metadata } from "next";
import StoreManager from "@/components/admin/store/StoreManager";
import { listStores } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Affiliate Stores" };

export default async function Page() {
  return <StoreManager stores={await listStores()} />;
}
