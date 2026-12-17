"use client";
import { useState, useEffect, useCallback, useRef } from "react";
export function useAdminItems<T>(url: string) {
  const [data, setData] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const running = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setError("");
    setLoading(true);
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      });
      const body = await res.json();
      if (!res.ok || !Array.isArray(body.items)) throw Error();
      if (!controller.signal.aborted) setData(body.items);
    } catch {
      if (!controller.signal.aborted)
        setError("تعذّر تحميل البيانات. راجع الاتصال وأعد المحاولة.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => running.current?.abort();
  }, [load]);
  return {
    items: data ?? [],
    loading,
    error,
    load,
    ready: data !== null && !loading && !error,
  };
}
