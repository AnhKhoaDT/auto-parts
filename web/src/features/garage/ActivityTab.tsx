"use client";

import { useEffect, useState } from "react";
import type { getDictionary } from "@/lib/i18n";
import { activityApi, type ActivityPage } from "@/lib/api";

// Internal IDs mean nothing to a buyer; order and claim codes do.
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

const BUYER_ACTIONS = [
  "AUTH_LOGIN", "AUTH_REGISTER", "AUTH_PASSWORD_RESET", "AUTH_PASSWORD_CHANGE", "AUTH_LOGOUT", "PROFILE_UPDATE", "PHONE_VERIFY", "ORDER_CREATE", "ORDER_TRANSFER_REPORTED",
  "ORDER_CANCEL", "REVIEW_CREATE", "POST_CREATE", "POST_DELETE", "POST_COMMENT_CREATE",
  "WARRANTY_ACTIVATE", "RMA_CLAIM_CREATED", "RMA_CLAIM_RESUBMITTED", "RMA_INBOUND_SHIPPED",
  "RMA_QUOTE_DECISION", "QUOTE_CREATE", "SELLER_APPLY", "SELLER_REGISTER", "GARAGE_VEHICLE_ADD",
  "GARAGE_VEHICLE_REMOVE", "SERVICE_LOG_CREATE", "SERVICE_LOG_DELETE",
  "ORDER_STATUS_UPDATE", "ORDER_DETAILS_UPDATE", "ORDER_DELETE", "USER_UPDATE", "USER_RESET_PASSWORD", "USER_ACTIVATE", "USER_DEACTIVATE",
] as const;

const control = "min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800";
const pager = "min-h-[44px] px-4 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-40";

// ActivityTab lists what the signed-in account has done.
export default function ActivityTab({ dict }: { dict: ReturnType<typeof getDictionary> }) {
  const t = dict.activity;
  const names: Record<string, string> = t.actions;
  const [filter, setFilter] = useState({ page: 1, action: "", from: "", to: "" });
  const [data, setData] = useState<ActivityPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setData(null);
    setFailed(false);
    activityApi
      .getMine(filter)
      .then((res) => !stale && setData(res))
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [filter, attempt]);

  const narrow = (patch: Partial<typeof filter>) => setFilter((prev) => ({ ...prev, page: 1, ...patch }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">{t.title}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.subtitle}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <label className="col-span-2 space-y-1 text-xs font-semibold text-slate-600">
          <span>{t.typeLabel}</span>
          <select value={filter.action} onChange={(e) => narrow({ action: e.target.value })} className={control}>
            <option value="">{t.allTypes}</option>
            {BUYER_ACTIONS.map((code) => (
              <option key={code} value={code}>{names[code]}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>{t.from}</span>
          <input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => narrow({ from: e.target.value })} className={control} />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">
          <span>{t.to}</span>
          <input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => narrow({ to: e.target.value })} className={control} />
        </label>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {failed ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-rose-700">{t.loadError}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={pager}>
              {t.retry}
            </button>
          </div>
        ) : !data ? (
          <p className="p-8 text-center text-sm text-slate-500">{t.loading}</p>
        ) : data.items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{t.empty}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.items.map((item) => (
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

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-200">
            <button type="button" disabled={filter.page <= 1} onClick={() => setFilter((f) => ({ ...f, page: f.page - 1 }))} className={pager}>
              {t.prev}
            </button>
            <span className="text-xs text-slate-500 font-mono">
              {t.pageOf.replace("{page}", String(data.page)).replace("{total}", String(data.totalPages))}
            </span>
            <button type="button" disabled={filter.page >= data.totalPages} onClick={() => setFilter((f) => ({ ...f, page: f.page + 1 }))} className={pager}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
