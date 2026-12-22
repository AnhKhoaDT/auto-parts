"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Shared modal/drawer overlay: ESC, backdrop click, focus trap and focus return.
const stack: HTMLElement[] = [];
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

interface Props {
  onClose: () => void;
  children: ReactNode;
  side?: "center" | "right";
  className?: string;
  dismissOnBackdrop?: boolean;
}

export function ModalOverlay({ onClose, children, side = "center", className = "", dismissOnBackdrop = true }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const dirty = useRef(false);
  const downOnBackdrop = useRef(false);
  closeRef.current = onClose;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const opener = document.activeElement as HTMLElement | null;
    stack.push(node);
    const heading = node.querySelector("h1,h2,h3");
    if (heading) {
      heading.id = heading.id || `modal-title-${stack.length}`;
      node.setAttribute("aria-labelledby", heading.id);
    }
    if (!node.contains(document.activeElement)) {
      const first = node.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? node).focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== node) return;
      // A row menu portaled over the modal handles its own keys (ESC closes only the menu).
      if ((e.target as HTMLElement | null)?.closest?.('[role="menu"]')) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab") {
        const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const active = document.activeElement;
        if (e.shiftKey && (active === items[0] || !node.contains(active))) {
          e.preventDefault();
          items[items.length - 1].focus();
        } else if (!e.shiftKey && (active === items[items.length - 1] || !node.contains(active))) {
          e.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      const i = stack.indexOf(node);
      if (i >= 0) stack.splice(i, 1);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  const layout = side === "right" ? "justify-end" : "items-center justify-center p-4";
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      onInput={() => {
        dirty.current = true;
      }}
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (dismissOnBackdrop && !dirty.current && downOnBackdrop.current && e.target === e.currentTarget) closeRef.current();
      }}
      className={`fixed inset-0 ${/\bz-/.test(className) ? "" : "z-[100]"} flex ${/\bbg-/.test(className) ? "" : "bg-slate-950/50"} outline-none ${layout} ${className}`}
    >
      {children}
    </div>
  );
}
