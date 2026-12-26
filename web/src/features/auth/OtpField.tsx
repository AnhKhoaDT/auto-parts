"use client";

import { useId, useState } from "react";

const LENGTH = 6;

// One real input lies over the boxes, so paste, SMS autofill and screen readers work natively.
export default function OtpField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
        {label}
      </label>
      <div className="relative">
        <div aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              className={`flex h-12 items-center justify-center rounded-lg border bg-slate-950 text-xl font-bold tabular-nums text-white ${
                focused && i === active ? "border-sky-500 ring-2 ring-sky-500/30" : "border-slate-700"
              }`}
            >
              {value[i]}
            </span>
          ))}
        </div>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, LENGTH))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern={`\\d{${LENGTH}}`}
          className="absolute inset-0 w-full cursor-text opacity-0"
        />
      </div>
    </div>
  );
}
