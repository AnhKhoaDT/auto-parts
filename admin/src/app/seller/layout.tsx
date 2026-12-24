import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: getDictionary("vi").sellerPortal.tabTitle };

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
