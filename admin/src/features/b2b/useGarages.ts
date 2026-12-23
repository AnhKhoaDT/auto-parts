"use client";
import { useCallback, useEffect, useState } from "react";
import { adminB2bApi, B2BMetrics } from "@/lib/api";
export const GARAGES_PAGE_SIZE = 50;
interface Query {
  status: string;
  province: string;
  search: string;
  page: number;
}
// useGarages loads the paged garage list together with network-wide credit and debt totals.
export function useGarages({ status, province, search, page }: Query) {
  const [data, setData] = useState<B2BMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    adminB2bApi
      .getGarages({ status, province, search: search || undefined, page, limit: GARAGES_PAGE_SIZE })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, province, search, page, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}
