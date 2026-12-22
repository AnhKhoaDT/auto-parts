"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
export interface RowAction {
  key: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}
interface Props {
  actions: RowAction[];
  label?: string;
}
const MENU_W = 208;
// Portal-based row menu so table overflow containers never clip it.
export default function RowActionMenu({ actions, label }: Props) {
  const dict = getDictionary("vi");
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const items = actions.filter((a) => !a.hidden);
  const ariaLabel = label || dict.common.moreActions;
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  }, []);
  useLayoutEffect(() => {
    if (!open || !btnRef.current || !menuRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const h = menuRef.current.offsetHeight;
    const top = r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - 4 - h) : r.bottom + 4;
    const left = Math.min(Math.max(8, r.right - MENU_W), window.innerWidth - MENU_W - 8);
    setPos({ top, left });
    menuRef.current.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      close(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", onScroll);
    const timer = window.setTimeout(() => window.addEventListener("scroll", onScroll, true), 300);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, close]);
  const onMenuKey = (e: React.KeyboardEvent) => {
    const els = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      els[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      els[els.length - 1]?.focus();
    } else if (e.key === "Tab") {
      close(false);
    }
  };
  if (items.length === 0) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          setPos(null);
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setPos(null);
            setOpen(true);
          }
        }}
        className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            onKeyDown={onMenuKey}
            onClick={(e) => e.stopPropagation()}
            style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, width: MENU_W, visibility: pos ? "visible" : "hidden" }}
            className="z-[120] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {items.map((a) => (
              <button
                key={a.key}
                type="button"
                role="menuitem"
                disabled={a.disabled}
                onClick={() => {
                  close(false);
                  a.onClick();
                }}
                className={`flex w-full min-h-[44px] sm:min-h-[36px] items-center px-3 text-left text-xs font-semibold whitespace-nowrap outline-none focus:bg-slate-100 hover:bg-slate-100 disabled:opacity-40 ${
                  a.danger ? "text-rose-700 border-t border-slate-100 mt-1 hover:bg-rose-50 focus:bg-rose-50" : "text-slate-700"
                }`}
              >
                <span className="truncate">{a.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
