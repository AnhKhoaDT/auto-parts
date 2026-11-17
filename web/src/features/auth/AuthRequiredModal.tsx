"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, LogIn, ArrowLeft } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";

interface AuthRequiredModalProps {
  isOpen: boolean;
  title?: string;
  description?: string;
  redirectPath: string;
  onCancel?: () => void;
  cancelLabel?: string;
  dict: ReturnType<typeof getDictionary>;
}

// AuthRequiredModal requests user confirmation before navigating to the sign-in page.
export default function AuthRequiredModal({
  isOpen,
  title,
  description,
  redirectPath,
  onCancel,
  cancelLabel,
  dict,
}: AuthRequiredModalProps) {
  const router = useRouter();

  // Close modal when user presses escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && onCancel) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const handleConfirmLogin = () => {
    router.push(`/dang-nhap?redirect=${encodeURIComponent(redirectPath)}`);
  };

  const handleDismiss = () => {
    if (onCancel) {
      onCancel();
    } else {
      router.push("/");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
        {/* Icon Container */}
        <div className="h-14 w-14 rounded-2xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center mx-auto shadow-xs">
          <ShieldCheck className="h-7 w-7" />
        </div>

        {/* Content */}
        <div className="space-y-2">
          <h3 className="text-lg font-black text-slate-900 tracking-tight">
            {title || dict.auth.authRequiredTitle}
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
            {description || dict.auth.authRequiredDesc}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleDismiss}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{cancelLabel || dict.auth.cancelOrLater}</span>
          </button>

          <button
            type="button"
            onClick={handleConfirmLogin}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-1.5"
          >
            <LogIn className="h-4 w-4" />
            <span>{dict.auth.loginNow}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
