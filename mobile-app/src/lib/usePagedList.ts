// One hook for every server-paged list: first load, pull-to-refresh,
// infinite scroll ("load more"), and the loading / error / empty states.
//
// Angular equivalent: config.limit / config.currentPage + loadX() +
// ngx-pagination, with a page of rows replaced by an ever-growing list.

import { errorMessage } from "@/api/client";
import type { Paged } from "@/api/common";
import { useCallback, useEffect, useRef, useState } from "react";

export const PAGE_SIZE = 25;

export function usePagedList<T>(
  fetcher: (page: number, limit: number) => Promise<Paged<T>>,
  /** Re-fetch from page 1 whenever these change (filters, search). */
  deps: unknown[],
) {
  const [data, setData] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const fetchRef = useRef(fetcher);
  useEffect(() => {
    fetchRef.current = fetcher;
  });

  const load = useCallback(async (mode: "first" | "refresh" = "first") => {
    const my = ++seq.current;
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchRef.current(1, PAGE_SIZE);
      if (my !== seq.current) return; // a newer search answered first
      setData(res.data);
      setTotal(res.count);
      setPage(1);
    } catch (e) {
      if (my !== seq.current) return;
      setError(errorMessage(e));
    } finally {
      if (my === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load("first");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || refreshing || data.length >= total) return;
    const my = seq.current;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await fetchRef.current(next, PAGE_SIZE);
      if (my !== seq.current) return;
      setData((d) => [...d, ...res.data]);
      setTotal(res.count);
      setPage(next);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, refreshing, data.length, total, page]);

  return {
    data,
    setData,
    total,
    loading,
    refreshing,
    loadingMore,
    error,
    reload: () => load("first"),
    refresh: () => load("refresh"),
    loadMore,
  };
}

/** Number of filters that are set — the badge on the filter button. */
export function countFilters(f: Record<string, unknown>): number {
  return Object.values(f).filter((v) =>
    Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && `${v}`.trim() !== "",
  ).length;
}
