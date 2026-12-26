"use client";

import { InputHTMLAttributes, ReactNode, useId, useState } from "react";
import { Be_Vietnam_Pro } from "next/font/google";
import { Eye, EyeOff, Loader2, Package, ShieldAlert, Tag, Truck } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

const font = Be_Vietnam_Pro({ subsets: ["vietnamese", "latin"], weight: ["400", "500", "700"] });

// The top rule color tells the two portals apart at a glance.
const PORTALS = { admin: "border-t-slate-900", seller: "border-t-amber-500" };

export const inputClass =
  "w-full h-11 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15";

export const linkClass = "font-medium text-sky-700 underline-offset-4 hover:underline";

interface AuthShellProps {
  portal: keyof typeof PORTALS;
  title: string;
  hint?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export default function AuthShell({ portal, title, hint, children, footer }: AuthShellProps) {
  const dict = getDictionary("vi");
  return (
    <main className={`${font.className} flex min-h-screen bg-slate-50 text-slate-900`}>
      {portal === "seller" && <SellerShowcase />}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px]">
          <p className="mb-4 flex items-center gap-2.5 text-sm font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-amber-400">KV</span>
            {portal === "admin" ? dict.auth.portalName : dict.auth.sellerPortalName}
          </p>
          <div className={`rounded-xl border border-t-4 border-slate-200 bg-white p-6 sm:p-8 ${PORTALS[portal]}`}>
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {hint && <p className="mt-1.5 text-sm text-slate-600">{hint}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 space-y-2 text-center text-sm text-slate-600">{footer}</div>}
        </div>
      </div>
    </main>
  );
}

function SellerShowcase() {
  const dict = getDictionary("vi");
  const s = dict.sellerPortal.showcase;
  const features = [
    { icon: Package, title: s.feature1Title, desc: s.feature1Desc },
    { icon: Truck, title: s.feature2Title, desc: s.feature2Desc },
    { icon: Tag, title: s.feature3Title, desc: s.feature3Desc },
  ];
  return (
    <aside className="hidden w-5/12 flex-col justify-center border-r border-slate-800 bg-slate-900 p-12 text-white lg:flex">
      <h2 className="mb-8 text-3xl font-bold leading-tight tracking-tight">{s.heading}</h2>
      <ul className="space-y-6">
        {features.map(({ icon: Icon, title, desc }) => (
          <li key={title} className="flex gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-amber-400">
              <Icon className="h-4 w-4" />
            </span>
            <span>
              <span className="mb-1 block text-sm font-bold">{title}</span>
              <span className="block text-sm leading-relaxed text-slate-400">{desc}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function Field({ label, note, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; note?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {note && <span className="font-normal text-slate-500"> ({note})</span>}
      </label>
      <input id={id} className={inputClass} {...input} />
    </div>
  );
}

export function PasswordField({ label, note, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; note?: string }) {
  const dict = getDictionary("vi");
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {note && <span className="font-normal text-slate-500"> ({note})</span>}
      </label>
      <div className="relative">
        <input id={id} {...input} type={visible ? "text" : "password"} className={`${inputClass} pr-12`} />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? dict.auth.hidePassword : dict.auth.showPassword}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-500 hover:text-slate-900"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormAlert({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
