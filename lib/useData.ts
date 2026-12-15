"use client";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";

const cache = new Map<string, Promise<unknown>>();

/** Loads a view model once per role per session. Reset (epoch) throws the cache away. */
export function useData<T>(key: string, loader: (role: Role) => Promise<T>): { data: T | undefined; loading: boolean } {
  const role = useSession((s) => s.role);
  const epoch = useSession((s) => s.epoch);
  const ready = useSession((s) => s.brain.ready);
  const k = `${epoch}:${role}:${key}`;
  const [state, setState] = useState<{ k: string; data?: T; error?: Error }>({ k });
  useEffect(() => {
    if (!ready) return;
    let live = true;
    for (const key of cache.keys()) if (!key.startsWith(epoch + ":")) cache.delete(key);
    let p = cache.get(k) as Promise<T> | undefined;
    if (!p) { p = loader(role); cache.set(k, p); }
    p.then((data) => live && setState({ k, data })).catch((error: Error) => live && setState({ k, error }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, ready]);
  if (state.k === k && state.error) throw state.error; // fail loudly, e.g. ADAPTER=live
  const data = state.k === k ? state.data : undefined;
  return { data, loading: data === undefined };
}
