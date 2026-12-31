import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import ToastProvider from "@/components/ui/ToastProvider";
import ResponsiveTables from "@/components/ui/ResponsiveTables";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Phụ Tùng Ô Tô KV - Quản Trị Hệ Thống",
  description: "Cổng điều hành và quản lý phụ tùng, đơn hàng Gara Phụ Tùng Ô Tô KV",
};

// RootLayout provides workspace layout for AutoParts operational admin.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen bg-canvas text-slate-900 antialiased">
        <ToastProvider>{children}</ToastProvider>
        <ResponsiveTables />
      </body>
    </html>
  );
}

