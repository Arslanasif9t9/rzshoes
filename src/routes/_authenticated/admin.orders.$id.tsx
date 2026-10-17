import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminOrderQuery, orderDate, ORDER_STATUSES, rs, STATUS_CLASS, STATUS_LABEL, type OrderStatus, type OrderWithItems } from "@/lib/admin-orders";
import { toDigits, waUrl } from "@/lib/store-settings";
import { OrderTimeline } from "@/components/order-timeline";
import { Input } from "@/components/ui/input";
import { PLACEHOLDER_IMAGE } from "@/lib/products";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/admin/orders/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(adminOrderQuery(params.id)),
  component: OrderDetail,
});

function OrderDetail() {
  const { id } = Route.useParams();
  const { data: order } = useSuspenseQuery(adminOrderQuery(id));
  if (!order) return <div className="py-20 text-center"><p className="text-muted-foreground">Order not found.</p><Button asChild className="mt-4"><Link to="/admin/orders">Back to orders</Link></Button></div>;
  return <Detail key={order.id} order={order} />;
}

function Detail({ order }: { order: OrderWithItems }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [note, setNote] = useState(order.admin_note ?? "");
  const [busy, setBusy] = useState(false);
  const [courier, setCourier] = useState(order.courier ?? "");
  const [tracking, setTracking] = useState(order.tracking_number ?? "");
  const [shipBusy, setShipBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });

  async function changeStatus(next: OrderStatus) {
    const prev = status;
    setStatus(next);
    const { error } = await supabase.from("orders").update({ status: next }).eq("id", order.id);
    if (error) { setStatus(prev); toast.error(error.message); return; }
    toast.success(`Status: ${STATUS_LABEL[next]}`);
    refresh();
  }
  async function saveShipping() {
    setShipBusy(true);
    const { error } = await supabase.from("orders").update({ courier: courier.trim(), tracking_number: tracking.trim() }).eq("id", order.id);
    setShipBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Shipping details saved");
    refresh();
  }
  async function saveNote() {
    setBusy(true);
    const { error } = await supabase.from("orders").update({ admin_note: note.trim() }).eq("id", order.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Note saved");
    refresh();
  }

  const wa = waUrl(toDigits(order.phone), `Assalam-o-Alaikum ${order.customer_name}! This is R.Z Shoes about your order ${order.order_number} (${rs(order.total)}). Shall we confirm it for you?`);

  return (
    <div>
      <Link to="/admin/orders" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> ALL ORDERS</Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl text-primary">{order.order_number}</h1><p className="text-sm text-muted-foreground">{orderDate(order.created_at)} · {order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method}</p></div>
        <div className="flex items-center gap-3">
          <span className={`border px-2 py-1 text-[10px] font-bold ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status].toUpperCase()}</span>
          <Select value={status} onValueChange={(v) => changeStatus(v as OrderStatus)}>
            <SelectTrigger className="w-40" aria-label="Order status"><SelectValue /></SelectTrigger>
            <SelectContent>{ORDER_STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="border border-border bg-card">
          <h2 className="border-b border-border p-4 text-lg text-primary">Items</h2>
          <ul className="divide-y divide-border">
            {order.order_items.map((i) => (
              <li key={i.id} className="flex gap-3 p-4 text-sm">
                <img src={i.image_url ?? PLACEHOLDER_IMAGE} alt={i.name} className="size-16 shrink-0 bg-background object-cover" />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="text-xs text-muted-foreground">{i.sku} · Size {i.size || "—"} · {rs(i.unit_price)} × {i.quantity}</p></div>
                <span>{rs(i.unit_price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-border p-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(order.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Delivery</dt><dd>{order.delivery_fee === 0 ? "Free" : rs(order.delivery_fee)}</dd></div>
            <div className="flex justify-between text-base"><dt>Total (collect on delivery)</dt><dd className="font-medium text-primary">{rs(order.total)}</dd></div>
          </dl>
        </section>

        <div className="grid gap-6">
          <section className="border border-border bg-card p-4 text-sm">
            <h2 className="text-lg text-primary">Customer</h2>
            <p className="mt-3 font-medium">{order.customer_name}</p>
            <p className="mt-1 text-muted-foreground">{order.phone}</p>
            <p className="mt-3">{order.address}</p>
            <p className="text-muted-foreground">{order.city}</p>
            {order.notes && <p className="mt-3 border-t border-border pt-3"><span className="text-xs text-muted-foreground">Customer note:</span><br />{order.notes}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>
              <Button asChild size="sm" variant="outline"><a href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}><Phone /> Call</a></Button>
            </div>
          </section>
          <section className="border border-border bg-card p-4">
            <h2 className="text-lg text-primary">Shipping</h2>
            <p className="text-xs text-muted-foreground">Customers see this on their order page.</p>
            <div className="mt-3 grid gap-3">
              <Input list="couriers" placeholder="Courier (e.g. TCS, Leopards)" maxLength={60} value={courier} onChange={(e) => setCourier(e.target.value)} />
              <datalist id="couriers">{["TCS", "Leopards", "M&P", "Trax", "PostEx", "Pakistan Post"].map((c) => <option key={c} value={c} />)}</datalist>
              <Input placeholder="Tracking number" maxLength={60} value={tracking} onChange={(e) => setTracking(e.target.value)} />
            </div>
            <Button className="mt-3" size="sm" disabled={shipBusy || (courier.trim() === (order.courier ?? "") && tracking.trim() === (order.tracking_number ?? ""))} onClick={saveShipping}>{shipBusy ? "Saving…" : "Save shipping"}</Button>
          </section>
          <section className="border border-border bg-card p-4">
            <h2 className="text-lg text-primary">Timeline</h2>
            <div className="mt-4"><OrderTimeline status={status} history={order.order_status_history} /></div>
          </section>
          <section className="border border-border bg-card p-4">
            <h2 className="text-lg text-primary">Internal note</h2>
            <p className="text-xs text-muted-foreground">Only admins can see this.</p>
            <Textarea className="mt-3" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button className="mt-3" size="sm" disabled={busy || note.trim() === (order.admin_note ?? "")} onClick={saveNote}>{busy ? "Saving…" : "Save note"}</Button>
          </section>
        </div>
      </div>
    </div>
  );
}
