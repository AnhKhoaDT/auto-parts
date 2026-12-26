import Link from "next/link";
import { notFound } from "next/navigation";
import Footer from "@/components/layout/Footer";
import { getDictionary } from "@/lib/i18n";
import { fillTemplate } from "@/lib/policy.mjs";
import { getApiUrl, SiteSettings } from "@/lib/api";
import content from "@/locales/policies.vi.json";

interface PolicyPage {
  title: string;
  intro: string;
  b2b?: boolean;
  sections: { h: string; p: string[]; b2b?: boolean }[];
  list?: string;
  cta?: { label: string; href: string };
}

const pages: Record<string, PolicyPage> = content.pages;

export function generateStaticParams() {
  return Object.keys(pages).map((slug) => ({ slug }));
}

async function fetchSettings(): Promise<SiteSettings | null> {
  try {
    const res = await fetch(`${getApiUrl()}/settings`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return ((await res.json()) as { settings?: SiteSettings }).settings ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return pages[slug] ? { title: pages[slug].title } : {};
}

// PolicyRoute renders one static legal page, filling owner facts from site settings.
export default async function PolicyRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!Object.hasOwn(pages, slug)) notFound();
  const page = pages[slug];
  const dict = getDictionary("vi");
  const settings = await fetchSettings();
  const b2b = settings?.feature_flags?.b2b_garage === true;
  if (page.b2b && !b2b) notFound();

  const money = (n?: number) => (n === undefined ? "" : `${new Intl.NumberFormat("vi-VN").format(n)}đ`);
  const values: Record<string, unknown> = {
    ...settings,
    ...settings?.legal_info,
    express_fee: money(settings?.express_shipping_fee),
    standard_fee: money(settings?.standard_shipping_fee),
    free_threshold: money(settings?.free_ship_threshold),
  };
  const fill = (text: string) => fillTemplate(text, values);
  const sections = page.sections
    .filter((s) => b2b || !s.b2b)
    .map((s) => ({ h: s.h, p: s.p.map(fill).filter((t): t is string => t !== null) }))
    .filter((s) => s.p.length > 0);
  const extra = page.list === "warranty_policies" ? (settings?.warranty_policies ?? []).filter((t) => t.trim()) : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-10 bg-slate-900 px-4 sm:px-8 xl:px-12">
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-4 text-sm">
          <Link href="/" className="min-h-[44px] flex items-center font-black text-white">
            {dict.brand.name}
            <span className="text-sky-400">{dict.brand.extension}</span>
          </Link>
          <Link href="/" className="min-h-[44px] flex items-center text-slate-300 hover:text-white">
            {content.home}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-8 py-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{page.title}</h1>
        <p className="mt-1 text-xs text-slate-500">{content.updated}</p>
        {fill(page.intro) && <p className="mt-4 text-sm leading-relaxed text-slate-700">{fill(page.intro)}</p>}

        {sections.map((s) => (
          <section key={s.h} className="mt-7">
            <h2 className="text-base font-bold">{s.h}</h2>
            {s.p.map((text) => (
              <p key={text} className="mt-2 text-sm leading-relaxed text-slate-700 break-words">
                {text}
              </p>
            ))}
          </section>
        ))}

        {extra.length > 0 && (
          <ul className="mt-7 list-disc pl-5 space-y-2 text-sm leading-relaxed text-slate-700">
            {extra.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
        {page.cta && (
          <Link
            href={page.cta.href}
            className="mt-7 inline-flex min-h-[44px] items-center rounded-lg bg-sky-600 px-5 text-sm font-bold text-white hover:bg-sky-500"
          >
            {page.cta.label}
          </Link>
        )}

        <nav aria-label={content.other} className="mt-10 border-t border-slate-200 pt-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{content.other}</h2>
          <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            {Object.entries(pages)
              .filter(([key, other]) => key !== slug && (b2b || !other.b2b))
              .map(([key, other]) => (
                <li key={key}>
                  <Link href={`/chinh-sach/${key}`} className="flex min-h-[44px] items-center text-sm text-sky-700 hover:underline">
                    {other.title}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </main>

      <Footer dict={dict} initialSettings={settings} />
    </div>
  );
}
