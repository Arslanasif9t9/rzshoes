import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, MessageCircle, Search } from "lucide-react";
import { adminOrdersQuery, orderDate, rs } from "@/lib/admin-orders";
import { standing, tiersQuery } from "@/lib/rewards";
import { toDigits, waUrl } from "@/lib/store-settings";
import { TierBadge } from "@/components/tier-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/customers")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOrdersQuery),
  component: Customers,
});

type Row = { key: string; name: string; phone: string; city: string; orders: number; delivered: number; cancelled: number; spent: number; last: string; account: boolean };

function Customers() {
  const { data: orders } = useSuspenseQuery(adminOrdersQuery);
  const tiers = useQuery(tiersQuery);
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const o of [...orders].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
      const key = o.phone_digits || o.phone;
      const r = map.get(key) ?? { key, name: o.customer_name, phone: o.phone, city: o.city, orders: 0, delivered: 0, cancelled: 0, spent: 0, last: o.created_at, account: false };
      r.name = o.customer_name; r.city = o.city; r.phone = o.phone; r.last = o.created_at;
      r.orders += 1;
      if (o.status === "delivered") { r.delivered += 1; r.spent += o.total; }
      if (o.status === "cancelled") r.cancelled += 1;
      if (o.user_id) r.account = true;
      map.set(key, r);
    }
    return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [orders]);
  const list = rows.filter((r) => !q.trim() || `${r.name} ${r.phone} ${r.city}`.toLowerCase().includes(q.trim().toLowerCase()));

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ["Name", "Phone", "City", "Orders", "Delivered", "Cancelled", "Delivered value", "Last order", "Has account"];
    const body = list.map((r) => [r.name, r.phone, r.city, r.orders, r.delivered, r.cancelled, r.spent, r.last.slice(0, 10), r.account ? "yes" : "no"].map(esc).join(","));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + [head.map(esc).join(","), ...body].join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `rz-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <h1 className="text-3xl text-primary">Customers</h1>
      <p className="text-sm text-muted-foreground">Everyone who has ordered, grouped by phone number. Only their order data is used. Message customers only if they agree to receive offers.</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Name, phone or city" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <p className="text-xs text-muted-foreground">{list.length} customers</p>
        <Button size="sm" variant="outline" className="ml-auto" disabled={list.length === 0} onClick={exportCsv}><Download /> Export CSV</Button>
      </div>
      <div className="mt-4 divide-y divide-border border border-border bg-card">
        {list.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No customers yet.</p>}
        {list.map((r) => {
          const tier = standing(tiers.data ?? [], r.delivered).current;
          return (
            <div key={r.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-medium">{r.name} {tier && <span className="ml-1 align-middle"><TierBadge name={tier.name} color={tier.color} /></span>}</p>
                <p className="text-xs text-muted-foreground">{r.phone} · {r.city} · {r.account ? "Has account" : "Guest"}</p>
              </div>
              <div className="text-xs text-muted-foreground"><p>{r.orders} {r.orders === 1 ? "order" : "orders"} · {r.delivered} delivered{r.cancelled ? ` · ${r.cancelled} cancelled` : ""}</p><p>Delivered value {rs(r.spent)} · last {orderDate(r.last)}</p></div>
              <Button asChild size="sm" variant="outline"><a href={waUrl(toDigits(r.phone))} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
