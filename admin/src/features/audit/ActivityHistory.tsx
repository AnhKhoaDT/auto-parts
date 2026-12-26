"use client";

import { useEffect, useState } from "react";
import type { getDictionary } from "@/lib/i18n";
import { sellerActivityApi, type ActivityEntry } from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, { DEFAULT_DATE_RANGE, rangeToDates } from "@/components/ui/DateRangeFilter";

// Internal IDs mean nothing to a shop; order, coupon and post codes do.
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

const SELLER_ACTIONS = [
  "AUTH_SELLER_LOGIN", "AUTH_SELLER_LOGOUT", "AUTH_PASSWORD_RESET", "AUTH_PASSWORD_CHANGE", "PHONE_VERIFY", "PRODUCT_CREATE", "PRODUCT_UPDATE", "PRODUCT_DELETE",
  "PRODUCT_IMPORT", "INVENTORY_UPDATE", "FITMENT_LINK", "FITMENT_UNLINK", "SELLER_ORDER_STATUS",
  "COUPON_CREATE", "COUPON_UPDATE", "COUPON_DELETE", "SELLER_PROFILE_UPDATE", "SELLER_BANK_UPDATE",
  "POST_CREATE", "POST_DELETE", "REVIEW_REPLY", "RMA_STATUS_UPDATED",
] as const;

// ActivityHistory lists what the signed-in seller account has done.
export default function ActivityHistory({ dict }: { dict: ReturnType<typeof getDictionary> }) {
  const t = dict.activity;
  const names: Record<string, string> = t.actions;
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [action, setAction] = useState("");
  const [range, setRange] = useState(DEFAULT_DATE_RANGE);
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setStatus("loading");
    sellerActivityApi
      .getMine({ page, action, ...rangeToDates(range) })
      .then((res) => {
        if (stale) return;
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setStatus("ready");
      })
      .catch(() => !stale && setStatus("error"));
    return () => {
      stale = true;
    };
  }, [page, action, range, attempt]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black text-slate-900">{t.title}</h1>
        <p className="text-xs text-slate-500 mt-0.5">{t.subtitle}</p>
      </div>

      <div className="flex flex-col gap-3 bg-white border border-slate-200 rounded-lg p-3.5">
        <select
          aria-label={t.typeLabel}
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="min-h-[44px] w-full sm:w-72 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
        >
          <option value="">{t.allTypes}</option>
          {SELLER_ACTIONS.map((code) => (
            <option key={code} value={code}>{names[code]}</option>
          ))}
        </select>
        <DateRangeFilter
          value={range}
          onChange={(next) => {
            setPage(1);
            setRange(next);
          }}
          labels={dict.filters}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {status === "loading" && <p className="p-8 text-center text-sm text-slate-500">{t.loading}</p>}
        {status === "error" && (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-rose-700">{t.loadError}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-sm font-bold text-slate-700"
            >
              {t.retry}
            </button>
          </div>
        )}
        {status === "ready" && items.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">{t.empty}</p>
        )}
        {status === "ready" && (
          <ul className="divide-y divide-slate-100">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900">{names[item.action] ?? t.unknownAction}</span>
                  {item.entityId && !UUID.test(item.entityId) && (
                    <span className="ml-2 font-mono text-xs text-slate-500 break-all">{item.entityId}</span>
                  )}
                  {item.status !== "SUCCESS" && <span className="ml-2 text-xs font-bold text-rose-700">{t.failed}</span>}
                  {item.byAdmin && <span className="ml-2 text-xs font-semibold text-amber-800">{t.byAdmin}</span>}
                </div>
                <time dateTime={item.createdAt} className="text-xs text-slate-500 font-mono">
                  {new Date(item.createdAt).toLocaleString("vi-VN")}
                </time>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          total={status === "ready" ? total : 0}
          limit={20}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>
    </div>
  );
}
