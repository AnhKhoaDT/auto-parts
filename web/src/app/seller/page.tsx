import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  ExternalLink,
  MessageCircle,
  Package,
  Store,
  Ticket,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import SellerShell from "@/features/seller/SellerShell";

const ADMIN_PORTAL_URL = `${process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001"}/seller/dang-nhap`;

// SellerPortalHandoffPage directs approved sellers to the dedicated Operations Portal.
export default function SellerPortalHandoffPage() {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const p = t.portal;

  const features = [
    { icon: Package, label: p.tabProducts },
    { icon: ClipboardList, label: p.tabOrders },
    { icon: MessageCircle, label: dict.multiChat.tabSeller },
    { icon: Ticket, label: dict.sellerCoupons.tabLabel },
  ];

  return (
    <SellerShell breadcrumbs={[{ label: p.breadcrumb }]}>
      <section className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="bg-slate-900 p-6 text-white sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {p.title}
              </h1>
              <p className="mt-1.5 text-sm text-slate-300">{p.subtitle}</p>
            </div>
          </div>
        </header>

        <div className="space-y-6 p-6 sm:p-8">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {features.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs font-semibold text-slate-700"
              >
                <Icon className="h-5 w-5 text-slate-900" />
                <span>{label}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href={ADMIN_PORTAL_URL}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {t.onboarding.goToPortal}
              <ExternalLink className="h-4 w-4" />
            </a>
            <Link
              href="/ban-hang/dang-ky"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              {p.goToOnboarding}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </SellerShell>
  );
}
