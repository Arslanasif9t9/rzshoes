import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, Download, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { adminOrdersQuery, orderDate, ORDER_STATUSES, rs, STATUS_CLASS, STATUS_LABEL, type OrderStatus } from "@/lib/admin-orders";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/orders/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOrdersQuery),
  component: OrdersAdmin,
});

function OrdersAdmin() {
  const { data: orders } = useSuspenseQuery(adminOrdersQuery);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [range, setRange] = useState<"all" | "today" | "week">("all");
  const qc = useQueryClient();
  const HOURS = 3_600_000;
  const waitingHours = (o: { status: OrderStatus; created_at: string }) => (o.status === "pending" ? Math.floor((Date.now() - new Date(o.created_at).getTime()) / HOURS) : 0);
  async function quickConfirm(id: string) {
    const { error } = await supabase.from("orders").update({ status: "confirmed" }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Order confirmed");
    void qc.invalidateQueries({ queryKey: ["admin"] });
  }
  const stats = useMemo(() => {
    const today = new Date().toDateString();
    const delivered = orders.filter((o) => o.status === "delivered");
    return [
      ["Pending", String(orders.filter((o) => o.status === "pending").length)],
      ["Orders today", String(orders.filter((o) => new Date(o.created_at).toDateString() === today).length)],
      ["All orders", String(orders.length)],
      ["Delivered revenue", rs(delivered.reduce((n, o) => n + o.total, 0))],
    ] as const;
  }, [orders]);
  const counts = useMemo(() => Object.fromEntries(ORDER_STATUSES.map((s) => [s, orders.filter((o) => o.status === s).length])) as Record<OrderStatus, number>, [orders]);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    const since = range === "today" ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : range === "week" ? Date.now() - 7 * 24 * HOURS : 0;
    return orders.filter((o) => (status === "all" || o.status === status) && new Date(o.created_at).getTime() >= since && (!k || `${o.order_number} ${o.customer_name} ${o.phone} ${o.city}`.toLowerCase().includes(k)));
  }, [orders, q, status, range]);
  const stale = orders.filter((o) => waitingHours(o) >= 24).length;

  function exportCsv() {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ["Order", "Date", "Name", "Phone", "City", "Address", "Status", "Courier", "Tracking", "Subtotal", "Discount", "Delivery", "COD amount", "Customer note"];
    const rows = list.map((o) => [o.order_number, new Date(o.created_at).toISOString().slice(0, 16).replace("T", " "), o.customer_name, o.phone, o.city, o.address, o.status, o.courier, o.tracking_number, o.subtotal, o.discount, o.delivery_fee, o.total, o.notes].map(esc).join(","));
    const blob = new Blob(["\ufeff" + [head.map(esc).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rz-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const tabs: [OrderStatus | "all", string, number][] = [["all", "All", orders.length], ...ORDER_STATUSES.map((s) => [s, STATUS_LABEL[s], counts[s]] as [OrderStatus, string, number])];

  return (
    <div>
      <h1 className="text-3xl text-primary">Orders</h1>
      <p className="text-sm text-muted-foreground">View customer orders and update their status.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([l, v]) => <div key={l} className="border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 text-2xl text-primary">{v}</p></div>)}</div>
      <div className="mt-6 flex flex-wrap gap-2">
        {tabs.map(([key, label, n]) => (
          <button key={key} type="button" onClick={() => setStatus(key)} aria-pressed={status === key}
            className={`border px-3 py-1.5 text-xs font-semibold ${status === key ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-primary"}`}>{label} ({n})</button>
        ))}
      </div>
      {stale > 0 && <p className="mt-4 border border-destructive/50 p-3 text-xs text-destructive">{stale} pending {stale === 1 ? "order has" : "orders have"} been waiting more than 24 hours. Please confirm or call the {stale === 1 ? "customer" : "customers"}.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {([["all", "All time"], ["today", "Today"], ["week", "Last 7 days"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)} className={`border px-3 py-1.5 text-xs font-semibold ${range === k ? "border-primary text-primary" : "border-border text-muted-foreground hover:text-primary"}`}>{l}</button>)}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={list.length === 0} onClick={exportCsv}><Download /> Export {list.length} to CSV</Button>
      </div>
      <div className="relative mt-4 max-w-sm"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Order no, name, phone, city" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="mt-4 divide-y divide-border border border-border bg-card">
        {list.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{orders.length === 0 ? "No orders yet." : "No orders found."}</p>}
        {list.map((o) => (
          <Link key={o.id} to="/admin/orders/$id" params={{ id: o.id }} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-background/60">
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-medium">{o.order_number} <span className="font-normal text-muted-foreground">· {o.customer_name}</span></p>
              <p className="text-xs text-muted-foreground">{o.city} · {o.phone} · {orderDate(o.created_at)}</p>
            </div>
            {waitingHours(o) >= 24 && <span className="text-xs text-destructive">Waiting {waitingHours(o) >= 48 ? `${Math.floor(waitingHours(o) / 24)} days` : "1 day"}</span>}
            <span className="text-sm text-primary">{rs(o.total)}</span>
            {o.status === "pending" && <Button type="button" size="sm" variant="outline" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void quickConfirm(o.id); }}><Check /> Confirm</Button>}
            <span className={`shrink-0 border px-2 py-1 text-[10px] font-bold ${STATUS_CLASS[o.status]}`}>{STATUS_LABEL[o.status].toUpperCase()}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
