import type { Metadata } from "next";
import { BrandsWorkspace } from "@/features/brands/components/brands-workspace";

export const metadata: Metadata = { title: "Brands" };

export default function BrandsPage() {
  return <BrandsWorkspace />;
}
