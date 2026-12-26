"use client";

import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { Shield, Search, RefreshCw, CheckCircle2, XCircle, Filter, X, AlertCircle, Clock } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminAuditApi, AuditLogItem } from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/components/ui/ToastProvider";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  rangeToDates,
} from "@/components/ui/DateRangeFilter";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { useB2B } from "@/features/settings/useB2B";

interface AuditLogsViewProps {
  dict: ReturnType<typeof getDictionary>;
}

// AuditLogsView displays paginated (50/page) system, authentication, and admin activity logs.
export default function AuditLogsView({ dict }: AuditLogsViewProps) {
  const b2b = useB2B();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [search, setSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const loadLogs = (targetPage = page) => {
    setLoading(true);
    setErrorMsg("");
    adminAuditApi
      .getLogs({
        page: targetPage,
        limit: 50,
        role: roleFilter || undefined,
        entityType: entityFilter || undefined,
        search: search.trim() || undefined,
        action: actionFilter || undefined,
        ...rangeToDates(dateRange),
      })
      .then((res) => {
        setLogs(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => {
        setErrorMsg(dict.audit.loadError);
        toast.error(dict.audit.loadError);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLogs(page);
  }, [page, roleFilter, entityFilter, actionFilter, dateRange]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      loadLogs(1);
    }
  };

  const actionNames: Record<string, string> = dict.activity.actions;
  const actionName = (code: string) => actionNames[code] ?? code;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Shield className="h-6 w-6 text-sky-600" />
            <span>{dict.audit.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.audit.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => loadLogs(page)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 transition shadow-2xs cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{dict.analytics.refresh}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filters & Search */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="flex items-center gap-2 flex-1 bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-2 transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.audit.searchPlaceholder}
                className="w-full bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-xs text-slate-800"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              {dict.audit.searchBtn}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={roleFilter}
              onChange={(e) => {
                setPage(1);
                setRoleFilter(e.target.value);
              }}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">{dict.audit.allRoles}</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SELLER">SELLER</option>
              <option value="CUSTOMER">CUSTOMER</option>
              {b2b && <option value="GARAGE">GARAGE</option>}
              <option value="GUEST">GUEST</option>
              <option value="SYSTEM">SYSTEM</option>
            </select>

            <select
              value={entityFilter}
              onChange={(e) => {
                setPage(1);
                setEntityFilter(e.target.value);
              }}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">{dict.audit.allEntities}</option>
              <option value="USER">USER</option>
              <option value="ORDER">ORDER</option>
              <option value="PRODUCT">PRODUCT</option>
              <option value="CATEGORY">CATEGORY</option>
              <option value="BRAND">BRAND</option>
              <option value="BANNER">BANNER</option>
              {b2b && <option value="GARAGE">GARAGE</option>}
              <option value="VEHICLE">VEHICLE</option>
              <option value="USER_VEHICLE">USER_VEHICLE</option>
              <option value="SETTINGS">SETTINGS</option>
              {["SELLER", "POST", "COUPON", "REVIEW", "QUOTE", "WARRANTY", "WARRANTY_CLAIM", "MAINTENANCE", "SYSTEM"].map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>

            <select
              value={actionFilter}
              aria-label={dict.activity.typeLabel}
              onChange={(e) => {
                setPage(1);
                setActionFilter(e.target.value);
              }}
              className="min-h-[44px] max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="">{dict.activity.allTypes}</option>
              {Object.entries(actionNames).map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <DateRangeFilter
            value={dateRange}
            onChange={(next) => {
              setPage(1);
              setDateRange(next);
            }}
            labels={dict.filters}
          />
        </div>
      </div>

      {/* Paginated Audit Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.audit.colTime}</th>
                <th className="py-3 px-4">{dict.audit.colActor}</th>
                <th className="py-3 px-4">{dict.audit.colAction}</th>
                <th className="py-3 px-4">{dict.audit.colEntity}</th>
                <th className="py-3 px-4">{dict.audit.colDescription}</th>
                <th className="py-3 px-4">{dict.audit.colStatus}</th>
                <th className="py-3 px-4 text-right">{dict.audit.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {dict.audit.empty}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-sky-50/40 transition cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">
                        {log.actorEmail || "—"}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {log.actorRole}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-sky-700 text-[11px]">
                      <span className="font-sans">{actionName(log.action)}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-700">{log.entityType}</span>
                      {log.entityId && (
                        <span className="block font-mono text-[10px] text-slate-400 break-all">
                          {log.entityId}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-xs break-words">{log.description}</td>
                    <td className="py-3 px-4">
                      {log.status === "SUCCESS" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{log.status}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <XCircle className="h-3 w-3" />
                          <span>{log.status}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <RowActionMenu actions={[{ key: "view", label: dict.audit.viewDetail, onClick: () => setSelectedLog(log) }]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={50}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {/* Audit Log Entry Detail Modal */}
      {selectedLog && (
        <ModalOverlay onClose={() => setSelectedLog(null)}>
          <div className="bg-white rounded-lg max-w-xl w-full p-6 sm:p-7 shadow-lg border border-slate-200 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Shield className="h-4 w-4 text-sky-600" />
                  <span>{dict.audit.detailTitle}</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 font-mono">
                  <Clock className="h-3 w-3" />
                  <span>{new Date(selectedLog.createdAt).toLocaleString("vi-VN")}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 space-y-3 text-xs pr-1">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {dict.audit.colActor}
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {selectedLog.actorEmail || "—"}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {selectedLog.actorRole}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {dict.audit.detailIp}
                  </span>
                  <span className="font-mono font-bold text-slate-900 block mt-0.5">
                    {selectedLog.ipAddress || "—"}
                  </span>
                  {selectedLog.actorId && (
                    <span className="text-[10px] font-mono text-slate-400 block break-all">
                      {dict.audit.detailActorId}: {selectedLog.actorId}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {dict.audit.colAction}
                  </span>
                  <span className="font-mono font-bold text-sky-700 block mt-0.5">
                    {actionName(selectedLog.action)} ({selectedLog.action})
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {dict.audit.colEntity}
                  </span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {selectedLog.entityType} {selectedLog.entityId ? `(${selectedLog.entityId})` : ""}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  {dict.audit.colDescription}
                </span>
                <p className="text-slate-800 font-medium leading-relaxed">{selectedLog.description}</p>
              </div>

              {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                <div className="p-3.5 rounded-lg bg-slate-900 text-slate-100">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">
                    {dict.audit.detailMetadata}
                  </span>
                  <pre className="text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
