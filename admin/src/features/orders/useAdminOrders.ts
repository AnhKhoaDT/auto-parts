"use client";
import { useCallback, useEffect, useState } from "react";
import { adminOrdersApi } from "@/lib/api";
import { DateRangeValue, matchesDateRange } from "@/components/ui/DateRangeFilter";
import type { AdminOrder } from "./PackingSlipModal";
export const ORDERS_PAGE_SIZE = 50;
const FETCH_ALL_LIMIT = 100;
interface Query {
  status: string;
  search: string;
  payment: string;
  dateRange: DateRangeValue;
  page: number;
}
const hasLocalFilter = (q: Query) =>
  q.payment !== "ALL" || q.dateRange.preset !== "ALL" || Boolean(q.dateRange.from || q.dateRange.to);
// useAdminOrders pages status/search on the server and loads every page only when payment or date filters are set.
export function useAdminOrders(q: Query) {
  const { status, search, payment, dateRange, page } = q;
  const [rows, setRows] = useState<AdminOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const query: Query = { status, search, payment, dateRange, page };
    const run = async () => {
      setLoading(true);
      setError(false);
      try {
        if (!hasLocalFilter(query)) {
          const res = await adminOrdersApi.getOrders({ status, search, page, limit: ORDERS_PAGE_SIZE });
          if (cancelled) return;
          setRows((res.orders ?? []) as AdminOrder[]);
          setTotal(res.total ?? res.orders?.length ?? 0);
          return;
        }
        const all: AdminOrder[] = [];
        for (let p = 1; ; p++) {
          const res = await adminOrdersApi.getOrders({ status, search, page: p, limit: FETCH_ALL_LIMIT });
          all.push(...((res.orders ?? []) as AdminOrder[]));
          if (p >= (res.totalPages ?? 1)) break;
        }
        if (cancelled) return;
        const matched = all.filter(
          (o) =>
            (payment === "ALL" || o.paymentMethod === payment) && matchesDateRange(o.createdAt, dateRange)
        );
        setTotal(matched.length);
        setRows(matched.slice((page - 1) * ORDERS_PAGE_SIZE, page * ORDERS_PAGE_SIZE));
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [status, search, payment, dateRange, page, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { rows, total, totalPages: Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE)), loading, error, reload };
}
