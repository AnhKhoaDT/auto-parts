import type { Metadata } from "next";
import { Be_Vietnam_Pro, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import ToastProvider from "@/components/ui/ToastProvider";
import ActivationGate from "@/features/auth/ActivationGate";
import SupportChatWidget from "@/components/chat/SupportChatWidget";
import { getApiUrl, SiteSettings } from "@/lib/api";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["vietnamese", "latin"],
  weight: ["600", "700"],
  variable: "--font-display",
  display: "swap",
});

async function fetchSiteSettings(): Promise<SiteSettings | null> {
  try {
    const res = await fetch(`${getApiUrl()}/settings`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    const data = (await res.json()) as { settings?: SiteSettings };
    return data?.settings ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await fetchSiteSettings();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  return {
    ...(settings?.company_name ? { title: settings.company_name } : {}),
    ...(settings?.announcement ? { description: settings.announcement } : {}),
    ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  };
}

// RootLayout wraps storefront layout with backend-sourced metadata and JSON-LD schema.
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await fetchSiteSettings();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const jsonLd = settings
    ? {
        "@context": "https://schema.org",
        "@type": "AutoPartsStore",
        name: settings.company_name,
        ...(siteUrl ? { url: siteUrl, logo: `${siteUrl}/logo.png` } : {}),
        telephone: settings.hotline,
        ...(settings.support_email ? { email: settings.support_email } : {}),
        address: {
          "@type": "PostalAddress",
          streetAddress: settings.headquarters_address,
          addressCountry: "VN",
        },
        ...(settings.working_hours ? { openingHours: settings.working_hours } : {}),
      }
    : null;

  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${barlowCondensed.variable}`}>
      <head>
        {jsonLd && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
        )}
      </head>
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)] antialiased overflow-x-hidden">
        <ToastProvider>
          {children}
          <SupportChatWidget />
          <ActivationGate />
        </ToastProvider>
      </body>
    </html>
  );
}
