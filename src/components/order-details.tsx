import { MessageSquare } from "lucide-react";
import { OrderTimeline } from "@/components/order-timeline";
import { orderDate, rs, STATUS_CLASS, STATUS_LABEL, type OrderStatus, type OrderWithItems } from "@/lib/admin-orders";
import { PLACEHOLDER_IMAGE } from "@/lib/products";
import { useStore } from "@/lib/store-settings";
import { openChat } from "@/lib/support";

/** One shape for both the signed-in account page and the guest /track page. */
export type TrackedOrder = {
  order_number: string;
  status: OrderStatus;
  created_at: string;
  subtotal: number;
  delivery_fee: number;
  discount: number;
  discount_label: string;
  total: number;
  courier: string;
  tracking_number: string;
  items: { name: string; size: string; quantity: number; unit_price: number; image_url: string | null }[];
  history: { status: OrderStatus; created_at: string }[];
  messages: { body: string; created_at: string }[];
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
  const store = useStore();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <h3 className="text-lg text-primary">Progress</h3>
        <div className="mt-4"><OrderTimeline status={order.status} history={order.history} /></div>
        {order.messages.length > 0 && (
          <div className="mt-5 border border-primary/40 p-3 text-sm">
            <p className="text-xs font-semibold text-primary">UPDATES FROM R.Z SHOES</p>
            <ul className="mt-2 space-y-3">{[...order.messages].reverse().map((m, n) => <li key={n}><p>{m.body}</p><p className="text-xs text-muted-foreground">{orderDate(m.created_at)}</p></li>)}</ul>
          </div>
        )}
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
              <div className="min-w-0 flex-1"><p className="truncate">{i.name}</p><p className="text-xs text-muted-foreground">{i.size ? `Size ${i.size} · ` : "No size chosen · "}Qty {i.quantity}</p></div>
              <span>{rs(i.unit_price * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(order.subtotal)}</dd></div>
          {order.discount > 0 && <div className="flex justify-between text-primary"><dt>{order.discount_label || "Discount"}</dt><dd>− {rs(order.discount)}</dd></div>}
          <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{order.delivery_fee === 0 ? "Free" : rs(order.delivery_fee)}</dd></div>
          <div className="flex justify-between text-base"><dt>Total (cash on delivery)</dt><dd className="font-medium text-primary">{rs(order.total)}</dd></div>
        </dl>
        {store.chat_enabled && <button type="button" onClick={() => openChat({ topic: "My order", orderNumber: order.order_number })} className="mt-4 inline-flex items-center gap-2 border border-primary px-3 py-2 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground"><MessageSquare className="size-4" /> Need help with this order? Chat with us</button>}
      </div>
    </div>
  );
}

/** A signed-in customer's order (with embedded rows) in the shape the shared order components use. */
export const toTracked = (o: OrderWithItems): TrackedOrder => ({ ...o, items: o.order_items, history: o.order_status_history, messages: o.order_messages ?? [] });
