import { OrderTimeline } from "@/components/order-timeline";
import { orderDate, rs, STATUS_CLASS, STATUS_LABEL, type OrderStatus } from "@/lib/admin-orders";
import { PLACEHOLDER_IMAGE } from "@/lib/products";

/** One shape for both the signed-in account page and the guest /track page. */
export type TrackedOrder = {
  order_number: string;
  status: OrderStatus;
  created_at: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  courier: string;
  tracking_number: string;
  items: { name: string; size: string; quantity: number; unit_price: number; image_url: string | null }[];
  history: { status: OrderStatus; created_at: string }[];
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`shrink-0 border px-2 py-1 text-[10px] font-bold ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status].toUpperCase()}</span>;
}

export function OrderHeader({ order }: { order: TrackedOrder }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-lg font-medium">{order.order_number}</p><p className="text-xs text-muted-foreground">Placed {orderDate(order.created_at)}</p></div>
      <div className="flex items-center gap-3"><span className="text-sm text-primary">{rs(order.total)}</span><StatusBadge status={order.status} /></div>
    </div>
  );
}

export function OrderDetails({ order }: { order: TrackedOrder }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <h3 className="text-lg text-primary">Progress</h3>
        <div className="mt-4"><OrderTimeline status={order.status} history={order.history} /></div>
        {(order.courier || order.tracking_number) && (
          <div className="mt-5 border border-border p-3 text-sm">
            <p className="text-xs text-muted-foreground">Courier</p><p>{order.courier || "—"}</p>
            <p className="mt-2 text-xs text-muted-foreground">Tracking number</p><p className="font-medium">{order.tracking_number || "—"}</p>
          </div>
        )}
      </div>
      <div>
        <h3 className="text-lg text-primary">Items</h3>
        <ul className="mt-4 divide-y divide-border">
          {order.items.map((i, n) => (
            <li key={n} className="flex gap-3 py-3 text-sm">
              <img src={i.image_url ?? PLACEHOLDER_IMAGE} alt={i.name} className="size-14 shrink-0 bg-background object-cover" />
              <div className="min-w-0 flex-1"><p className="truncate">{i.name}</p><p className="text-xs text-muted-foreground">Size {i.size || "—"} · Qty {i.quantity}</p></div>
              <span>{rs(i.unit_price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(order.subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{order.delivery_fee === 0 ? "Free" : rs(order.delivery_fee)}</dd></div>
          <div className="flex justify-between text-base"><dt>Total (cash on delivery)</dt><dd className="font-medium text-primary">{rs(order.total)}</dd></div>
        </dl>
      </div>
    </div>
  );
}
