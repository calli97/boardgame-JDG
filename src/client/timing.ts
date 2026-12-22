import { useEffect, useRef } from "react";

/** Llama a `fn` cuando pasan esos segundos desde que cambió `key`. Con null, no hace nada. */
export function useTimeout(fn: () => void, seconds: number | null, key: string) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (seconds === null) return;
    const t = setTimeout(() => latest.current(), seconds * 1000);
    return () => clearTimeout(t);
  }, [seconds, key]);
}
