"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  durationMs: number;
  createdAt: number;
}

type ToastListener = (item: ToastItem) => void;
const listeners = new Set<ToastListener>();

const emitToast = (variant: ToastVariant, message: string, durationMs = 3000) => {
  const item: ToastItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variant,
    message,
    durationMs,
    createdAt: Date.now(),
  };
  listeners.forEach((fn) => fn(item));
};

export const toast = {
  success: (message: string, durationMs = 3000) => emitToast("success", message, durationMs),
  error: (message: string, durationMs = 3000) => emitToast("error", message, durationMs),
  info: (message: string, durationMs = 3000) => emitToast("info", message, durationMs),
  warning: (message: string, durationMs = 3000) => emitToast("warning", message, durationMs),
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [remainingSec, setRemainingSec] = useState(Math.ceil(item.durationMs / 1000));
  const [progress, setProgress] = useState(100);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Date.now() - item.createdAt;
      const left = Math.max(0, item.durationMs - elapsed);
      setProgress((left / item.durationMs) * 100);
      setRemainingSec(Math.ceil(left / 1000));
      if (left <= 0) {
        clearInterval(interval);
        onDismissRef.current(item.id);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [item.id, item.createdAt, item.durationMs]);

  const styles: Record<ToastVariant, { border: string; bg: string; icon: React.ReactNode; bar: string; badge: string }> = {
    success: {
      border: "border-emerald-200",
      bg: "bg-white",
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />,
      bar: "bg-emerald-500",
      badge: "bg-emerald-50 text-emerald-700",
    },
    error: {
      border: "border-rose-200",
      bg: "bg-white",
      icon: <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />,
      bar: "bg-rose-500",
      badge: "bg-rose-50 text-rose-700",
    },
    info: {
      border: "border-sky-200",
      bg: "bg-white",
      icon: <Info className="h-4 w-4 text-sky-600 shrink-0" />,
      bar: "bg-sky-500",
      badge: "bg-sky-50 text-sky-700",
    },
    warning: {
      border: "border-amber-200",
      bg: "bg-white",
      icon: <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />,
      bar: "bg-amber-500",
      badge: "bg-amber-50 text-amber-700",
    },
  };

  const s = styles[item.variant];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto relative overflow-hidden rounded-xl border ${s.border} ${s.bg} shadow-md px-3.5 py-3 flex items-start gap-2.5 animate-in fade-in slide-in-from-right-4 duration-200`}
    >
      <div className="mt-0.5">{s.icon}</div>
      <p className="text-xs font-bold text-slate-800 leading-snug flex-1 pr-1">{item.message}</p>
      <div className="flex items-center gap-1.5 shrink-0">
        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${s.badge}`}>
          {remainingSec}s
        </span>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          className="p-0.5 text-slate-500 hover:text-slate-600 rounded transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-100">
        <div
          className={`h-full ${s.bar} transition-[width] duration-75 ease-linear`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

// ToastProvider renders top-left 3-second countdown notifications across the storefront.
export default function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handler: ToastListener = (item) => {
      setToasts((prev) => [item, ...prev].slice(0, 5));
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  const handleDismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <>
      {children}
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={handleDismiss} />
        ))}
      </div>
    </>
  );
}
