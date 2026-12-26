"use client";

import { useId, useState } from "react";

const LENGTH = 6;

// One real input lies over the boxes, so paste, SMS autofill and screen readers work natively.
export default function OtpField({ label, note, value, onChange }: { label: string; note?: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {note && <span className="font-normal text-slate-500"> ({note})</span>}
      </label>
      <div className="relative">
        <div aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              className={`flex h-12 items-center justify-center rounded-lg border bg-white text-xl font-bold tabular-nums ${
                focused && i === active ? "border-slate-900 ring-2 ring-slate-900/15" : "border-slate-300"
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
