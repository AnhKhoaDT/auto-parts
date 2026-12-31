import { MetadataRoute } from "next";
import policies from "@/locales/policies.vi.json";
import { getApiUrl } from "@/lib/api";
import { siteUrl as baseUrl } from "@/lib/site";

export const revalidate = 3600;

// shortcut: only the first 100 products (the API page limit); split into sitemap files when the catalog outgrows it.
async function productSlugs(): Promise<string[]> {
  try {
    const res = await fetch(`${getApiUrl()}/products?limit=100`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const data = (await res.json()) as { products?: { slug: string }[] };
    return data.products?.map((p) => p.slug) ?? [];
  } catch {
    return [];
  }
}

// sitemap generates dynamic XML sitemap for SEO discovery across automotive catalog routes.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/phu-tung`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/bao-hanh`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  const productRoutes: MetadataRoute.Sitemap = (await productSlugs()).map((slug) => ({
    url: `${baseUrl}/phu-tung/${slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const policyRoutes: MetadataRoute.Sitemap = Object.keys(policies.pages).map((slug) => ({
    url: `${baseUrl}/chinh-sach/${slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.3,
  }));

  return [...staticRoutes, ...productRoutes, ...policyRoutes];
}
