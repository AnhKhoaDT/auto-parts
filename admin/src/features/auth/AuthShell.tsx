"use client";

import { InputHTMLAttributes, ReactNode, useId, useState } from "react";
import { Eye, EyeOff, Loader2, Package, ShieldAlert, Tag, Truck } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

// The page color tells the two portals apart at a glance.
const PORTALS = { admin: "bg-brand-navy", seller: "bg-sky-600" };

export const inputClass =
  "w-full h-11 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20";

export const linkClass = "font-medium text-sky-700 underline-offset-4 hover:underline";

interface AuthShellProps {
  portal: keyof typeof PORTALS;
  title: string;
  hint?: string;
  children: ReactNode;
  footer?: ReactNode;
  // Wide forms drop the side showcase and use the whole page.
  wide?: boolean;
}

export default function AuthShell({ portal, title, hint, children, footer, wide }: AuthShellProps) {
  const dict = getDictionary("vi");
  return (
    <main className={`flex min-h-screen text-slate-900 ${PORTALS[portal]}`}>
      {portal === "seller" && !wide && <SellerShowcase />}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className={`w-full ${wide ? "max-w-3xl" : "max-w-[420px]"}`}>
          <p className="mb-4 flex items-center gap-2.5 text-base font-bold text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded bg-white text-sky-700">KV</span>
            {portal === "admin" ? dict.auth.portalName : dict.auth.sellerPortalName}
          </p>
          <div className="bg-white p-6 shadow-lg sm:p-8">
            <h1 className="text-xl font-bold">{title}</h1>
            {hint && <p className="mt-1.5 text-sm text-slate-600">{hint}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 space-y-2 text-center text-sm text-white [&_a]:text-white [&_a]:underline">{footer}</div>}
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
    <aside className="hidden w-5/12 flex-col justify-center p-12 text-white lg:flex">
      <h2 className="mb-8 text-3xl font-bold leading-tight tracking-tight">{s.heading}</h2>
      <ul className="space-y-6">
        {features.map(({ icon: Icon, title, desc }) => (
          <li key={title} className="flex gap-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center text-white">
              <Icon className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <span>
              <span className="mb-1 block text-sm font-bold">{title}</span>
              <span className="block text-sm leading-relaxed text-white/80">{desc}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; note?: string; error?: string };

const errorProps = (id: string, error?: string) => (error ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {});

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={`${id}-error`} className="mt-1 text-xs text-red-600">{message}</p>;
}

export function Field({ label, note, error, ...input }: InputProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {note && <span className="font-normal text-slate-500"> ({note})</span>}
      </label>
      <input id={id} className={`${inputClass} ${error ? "border-red-500" : ""}`} {...errorProps(id, error)} {...input} />
      <FieldError id={id} message={error} />
    </div>
  );
}

export function PasswordField({ label, note, error, ...input }: InputProps) {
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
        <input id={id} {...errorProps(id, error)} {...input} type={visible ? "text" : "password"} className={`${inputClass} pr-12 ${error ? "border-red-500" : ""}`} />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? dict.auth.hidePassword : dict.auth.showPassword}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-500 hover:text-slate-900"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      <FieldError id={id} message={error} />
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-800 disabled:opacity-60"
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
