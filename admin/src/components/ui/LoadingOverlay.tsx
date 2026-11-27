"use client";

interface LoadingOverlayProps {
  visible: boolean;
  label: string;
}

// LoadingOverlay renders a translucent screen overlay while page data is fetching.
export default function LoadingOverlay({ visible, label }: LoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div className="absolute inset-0 z-20 bg-slate-100/75 backdrop-blur-[1px] flex items-center justify-center rounded-xl min-h-[240px]">
      <div className="bg-white border border-slate-200 px-5 py-3.5 rounded-xl shadow-sm flex items-center gap-3">
        <span className="h-4 w-4 border-2 border-sky-600 border-t-transparent rounded-full animate-spin shrink-0" />
        <span className="text-xs font-bold text-slate-700">{label}</span>
      </div>
    </div>
  );
}

