import { rs } from "@/lib/admin-orders";

type Totals = { subtotal: number; discount: number; delivery_fee: number; total: number; discount_label: string };

/** Subtotal / discount / delivery / total, plus a free-delivery progress bar when the shop has a threshold. */
export function OrderTotals({ totals, threshold, estimate }: { totals: Totals; threshold: number | null; estimate?: string }) {
  const toFree = threshold != null && totals.delivery_fee > 0 ? Math.max(0, threshold - totals.subtotal) : 0;
  const pct = threshold ? Math.min(100, Math.round((totals.subtotal / threshold) * 100)) : 0;
  return (
    <>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(totals.subtotal)}</dd></div>
        {totals.discount > 0 && <div className="flex justify-between text-primary"><dt>{totals.discount_label || "Discount"}</dt><dd>− {rs(totals.discount)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{totals.delivery_fee === 0 ? "Free" : rs(totals.delivery_fee)}</dd></div>
        <div className="flex justify-between border-t border-border pt-3 text-base"><dt>Total</dt><dd className="font-medium text-primary">{rs(totals.total)}</dd></div>
      </dl>
      {totals.discount > 0 && <p className="mt-2 text-xs font-semibold text-primary">You save {rs(totals.discount)}</p>}
      {threshold != null && totals.delivery_fee === 0 && totals.discount_label.toLowerCase().includes("free delivery") === false && totals.subtotal >= threshold && <p className="mt-3 text-xs font-semibold text-primary">You have unlocked free delivery</p>}
      {toFree > 0 && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-xs text-muted-foreground">Add {rs(toFree)} more for free delivery.</p>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Payment: Cash on Delivery{estimate ? ` · Delivery in ${estimate}` : ""}</p>
    </>
  );
}
