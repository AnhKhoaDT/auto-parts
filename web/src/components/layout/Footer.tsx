"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi, SiteSettings } from "@/lib/api";

interface FooterProps {
  dict: ReturnType<typeof getDictionary>;
  initialSettings?: SiteSettings | null;
  skipInitialFetch?: boolean;
}

// Footer renders multi-column enterprise automotive contact, hub addresses, and dynamic policies from CMS.
export default function Footer({ dict, initialSettings, skipInitialFetch }: FooterProps) {
  const [settings, setSettings] = useState<SiteSettings | null>(initialSettings || null);

  useEffect(() => {
    if (initialSettings) {
      setSettings(initialSettings);
    }
  }, [initialSettings]);

  useEffect(() => {
    // Avoid redundant calls when overview payload was supplied by parent or on homepage
    if (skipInitialFetch || initialSettings) return;

    let isMounted = true;
    catalogApi
      .getSettings()
      .then((res) => {
        if (isMounted && res.settings) {
          setSettings(res.settings);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSettings]);

  const companyName = settings?.company_name || dict.footer.companyName;
  const addressHcm = settings?.headquarters_address || dict.footer.addressHcm;
  const addressHn = settings?.warehouse_address || dict.footer.addressHn;
  const phoneText = settings?.hotline
    ? `Hotline đặt hàng & Zalo: ${settings.hotline} (${settings.working_hours || "8:00 - 17:30"})`
    : dict.footer.phone;
  const emailText = settings?.support_email
    ? `Email kỹ thuật: ${settings.support_email}`
    : dict.footer.email;
  const copyrightText = settings?.copyright_text || dict.footer.copyright;
  const paymentDesc = settings?.payment_desc || dict.footer.paymentDesc;

  const defaultCustomerLinks = [
    { title: dict.footer.guideVin, url: "/chinh-sach/tra-cuu-vin" },
    { title: dict.footer.warrantyPolicy, url: "/bao-hanh" },
    { title: dict.footer.returnPolicy, url: "/chinh-sach/doi-tra" },
    { title: dict.footer.shippingPolicy, url: "/chinh-sach/giao-hang" },
  ];
  const forumOpen = settings?.feature_flags?.forum === true;
  const b2bOpen = settings?.feature_flags?.b2b_garage === true;
  const visible = (link: { url: string }) =>
    (forumOpen || !link.url.startsWith("/goc-ky-thuat")) && (b2bOpen || link.url !== "/chinh-sach/gara-doi-tac");
  const customerLinks = (
    settings?.customer_support_links && settings.customer_support_links.length > 0
      ? settings.customer_support_links
      : defaultCustomerLinks
  ).filter(visible);

  const defaultAboutLinks = [
    { title: dict.footer.aboutUs, url: "/chinh-sach/gioi-thieu" },
    { title: dict.footer.genuineCommit, url: "/chinh-sach/cam-ket-chat-luong" },
    { title: dict.footer.partnerGarages, url: "/chinh-sach/gara-doi-tac" },
    { title: dict.footer.recruitment, url: "/chinh-sach/tuyen-dung" },
  ];
  const aboutLinks = (
    settings?.about_links && settings.about_links.length > 0
      ? settings.about_links
      : defaultAboutLinks
  ).filter(visible);

  const defaultLegalLinks = [
    { title: dict.footer.companyInfo, url: "/chinh-sach/thong-tin-cong-ty" },
    { title: dict.footer.terms, url: "/chinh-sach/dieu-khoan" },
    { title: dict.footer.privacy, url: "/chinh-sach/bao-mat" },
    { title: dict.footer.paymentPolicy, url: "/chinh-sach/thanh-toan" },
    { title: dict.footer.complaints, url: "/chinh-sach/khieu-nai" },
    { title: dict.footer.sellerRules, url: "/chinh-sach/quy-che-nguoi-ban" },
  ];
  const legalLinks = settings?.legal_links?.length ? settings.legal_links : defaultLegalLinks;

  const paymentMethods =
    settings?.payment_methods && settings.payment_methods.length > 0
      ? settings.payment_methods
      : ["VietQR", "COD"];

  return (
    <footer className="bg-slate-900 border-t border-slate-800 text-slate-400 pt-10 pb-8 px-4 sm:px-8 xl:px-12 mt-12">
      <div className="mx-auto max-w-[1560px] grid grid-cols-1 md:grid-cols-4 gap-8 mb-8 text-xs">
        {/* Col 1: Company Profile */}
        <div className="md:col-span-1 space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white font-black text-xs">
              KV
            </span>
            <span className="text-base font-black text-white">
              {dict.brand.name}
              <span className="text-sky-400">{dict.brand.extension}</span>
            </span>
          </div>
          <p className="text-[11px] leading-relaxed font-bold text-slate-200">
            {companyName}
          </p>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {addressHcm}
          </p>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {addressHn}
          </p>
          <p className="text-xs font-bold text-sky-400">
            {phoneText}
          </p>
          <p className="text-[11px] text-slate-400">
            {emailText}
          </p>
        </div>

        {/* Col 2: Customer Care */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">
            {dict.footer.colCustomerCare}
          </h4>
          <ul className="space-y-0 sm:space-y-2 text-[11px]">
            {customerLinks.map((item, idx) => (
              <li key={idx}>
                {item.url && item.url !== "#" ? (
                  <Link href={item.url} className="hover:text-white transition flex items-center min-h-[44px] sm:min-h-0">
                    {item.title}
                  </Link>
                ) : (
                  <span className="hover:text-white cursor-pointer transition flex items-center min-h-[44px] sm:min-h-0">
                    {item.title}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Col 3: About KV Platform */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">
            {dict.footer.colAbout}
          </h4>
          <ul className="space-y-0 sm:space-y-2 text-[11px]">
            {aboutLinks.map((item, idx) => (
              <li key={idx}>
                {item.url && item.url !== "#" ? (
                  <Link href={item.url} className="hover:text-white transition flex items-center min-h-[44px] sm:min-h-0">
                    {item.title}
                  </Link>
                ) : (
                  <span className="hover:text-white cursor-pointer transition flex items-center min-h-[44px] sm:min-h-0">
                    {item.title}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Col 4: Payments & Security */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">
            {dict.footer.colPayment}
          </h4>
          <p className="text-[11px] leading-relaxed text-slate-400 mb-3">
            {paymentDesc}
          </p>
          <div className="flex flex-wrap gap-2">
            {paymentMethods.map((method, idx) => (
              <span
                key={idx}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300"
              >
                {method}
              </span>
            ))}
          </div>
          <ul className="mt-3 space-y-0 sm:space-y-2 text-[11px]">
            {legalLinks.map((item, idx) => (
              <li key={idx}>
                <Link href={item.url} className="hover:text-white transition flex items-center min-h-[44px] sm:min-h-0">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mx-auto max-w-[1560px] pt-6 pr-16 md:pr-0 border-t border-slate-800 text-center text-[11px] text-slate-400">
        {copyrightText}
      </div>
    </footer>
  );
}
