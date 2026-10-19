import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Saved pairs. Always kept in this browser; when the customer is signed in it is also mirrored to the database. */
const KEY = "rz-wishlist-v1";
const EMPTY: string[] = [];
let list: string[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(parsed)) list = parsed.filter((x): x is string => typeof x === "string").slice(0, 200);
  } catch { /* start empty */ }
}
function commit(next: string[]) {
  list = next.length ? next : EMPTY;
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function useWishlist(): string[] { return useSyncExternalStore(subscribe, () => { load(); return list; }, () => EMPTY); }

export async function toggleWishlist(sku: string) {
  load();
  const has = list.includes(sku);
  commit(has ? list.filter((s) => s !== sku) : [sku, ...list]);
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user.id;
    if (!uid) return;
    if (has) await supabase.from("wishlist").delete().eq("user_id", uid).eq("sku", sku);
    else await supabase.from("wishlist").upsert({ user_id: uid, sku }, { onConflict: "user_id,sku" });
  } catch { /* the local copy is still correct */ }
}

let syncedFor: string | null = null;
/** After sign-in: merge the browser list with the saved one, both ways. Safe to call often. */
export async function syncWishlist() {
  try {
    load();
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user.id ?? null;
    if (!uid || syncedFor === uid) return;
    syncedFor = uid;
    const { data } = await supabase.from("wishlist").select("sku").eq("user_id", uid);
    const remote = (data ?? []).map((r) => r.sku);
    const merged = Array.from(new Set([...list, ...remote]));
    if (merged.length !== list.length) commit(merged);
    const missing = merged.filter((s) => !remote.includes(s));
    if (missing.length) await supabase.from("wishlist").upsert(missing.map((sku) => ({ user_id: uid, sku })), { onConflict: "user_id,sku" });
  } catch { /* ignore */ }
}
