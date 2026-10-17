import { Check, X } from "lucide-react";
import { orderDate, type OrderStatus } from "@/lib/admin-orders";

type Entry = { status: OrderStatus; created_at: string };
const STEPS: [OrderStatus, string][] = [["pending", "Order placed"], ["confirmed", "Confirmed"], ["shipped", "Shipped"], ["delivered", "Delivered"]];

/** Vertical progress list for an order. Times come from order_status_history. */
export function OrderTimeline({ status, history }: { status: OrderStatus; history: Entry[] }) {
  const at = (s: OrderStatus) => [...(history ?? [])].reverse().find((h) => h.status === s)?.created_at;
  const cancelled = status === "cancelled";
  const reached = STEPS.findIndex(([s]) => s === status);
  const rows: { key: string; label: string; time?: string | undefined; state: "done" | "current" | "todo" | "cancelled" }[] = cancelled
    ? [{ key: "pending", label: "Order placed", time: at("pending"), state: "done" }, { key: "cancelled", label: "Cancelled", time: at("cancelled"), state: "cancelled" }]
    : STEPS.map(([s, label], i) => ({ key: s, label, time: at(s), state: i < reached ? "done" : i === reached ? (s === "delivered" ? "done" : "current") : "todo" }));
  return (
    <ol className="space-y-4">
      {rows.map((r) => (
        <li key={r.key} className="flex items-start gap-3">
          <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[10px] ${r.state === "done" ? "border-primary bg-primary text-primary-foreground" : r.state === "current" ? "border-primary text-primary" : r.state === "cancelled" ? "border-destructive bg-destructive text-destructive-foreground" : "border-border text-muted-foreground"}`}>
            {r.state === "done" ? <Check className="size-3" /> : r.state === "cancelled" ? <X className="size-3" /> : null}
          </span>
          <div className={r.state === "todo" ? "text-muted-foreground" : ""}>
            <p className="text-sm font-medium">{r.label}</p>
            {r.time && <p className="text-xs text-muted-foreground">{orderDate(r.time)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
