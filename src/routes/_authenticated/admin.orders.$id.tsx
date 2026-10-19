import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, MessageCircle, Phone, Printer, Send } from "lucide-react";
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
  const [msg, setMsg] = useState("");
  const [msgBusy, setMsgBusy] = useState(false);
  const digits = (order.phone_digits ?? "").toString();
  const history = useQuery({
    queryKey: ["admin", "customer-history", digits, order.id],
    enabled: digits.length === 10,
    queryFn: async () => {
      const { data, error } = await supabase.from("orders").select("status").eq("phone_digits", digits).neq("id", order.id);
      if (error) throw error;
      const rows = data ?? [];
      return { total: rows.length, delivered: rows.filter((r) => r.status === "delivered").length, cancelled: rows.filter((r) => r.status === "cancelled").length };
    },
  });
  const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { pending: "confirmed", confirmed: "shipped", shipped: "delivered" };
  const next = NEXT[status];
  const no = order.order_number;
  const templates: [string, string][] = [
    ["Confirmed", `Your order ${no} is confirmed. We will ship it soon.`],
    ["Shipped", `Your order ${no} has been shipped${courier.trim() ? ` via ${courier.trim()}` : ""}${tracking.trim() ? `. Tracking number: ${tracking.trim()}` : ""}.`],
    ["Delivered", `Your order ${no} was delivered. Thank you for shopping with R.Z Shoes!`],
    ["Delay", `Sorry, your order ${no} is a little delayed. We will update you very soon.`],
  ];
  async function sendMessage() {
    const body = msg.trim();
    if (!body) return;
    setMsgBusy(true);
    const { error } = await supabase.from("order_messages").insert({ order_id: order.id, body });
    setMsgBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Message added. The customer sees it on their order page.");
    setMsg("");
    refresh();
  }
  function printSlip() {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) { toast.error("Please allow pop-ups to print the packing slip."); return; }
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
    const rows = order.order_items.map((i) => `<tr><td>${esc(i.name)}<br><small>${esc(i.sku)}</small></td><td>${i.size ? esc(i.size) : "-"}</td><td>${i.quantity}</td><td style="text-align:right">${rs(i.unit_price * i.quantity)}</td></tr>`).join("");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(no)}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#111}h1{margin:0 0 4px;font-size:22px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ccc;padding:8px;text-align:left;font-size:14px}.box{border:2px solid #111;padding:12px;margin-top:16px;font-size:16px}small{color:#555}</style></head><body><h1>R.Z Shoes - ${esc(no)}</h1><small>${esc(orderDate(order.created_at))}</small><div class="box"><b>Deliver to:</b><br>${esc(order.customer_name)}<br>${esc(order.address)}<br>${esc(order.city)}<br><b>Phone: ${esc(order.phone)}</b></div><table><tr><th>Item</th><th>Size</th><th>Qty</th><th style="text-align:right">Amount</th></tr>${rows}</table><p style="text-align:right;font-size:14px">Subtotal ${rs(order.subtotal)}${order.discount > 0 ? `<br>${esc(order.discount_label || "Discount")} - ${rs(order.discount)}` : ""}<br>Delivery ${order.delivery_fee === 0 ? "Free" : rs(order.delivery_fee)}</p><div class="box" style="text-align:right"><b>COLLECT ON DELIVERY: ${rs(order.total)}</b></div>${order.notes ? `<p><b>Customer note:</b> ${esc(order.notes)}</p>` : ""}<script>window.onload=function(){window.print()}</${'script'}></body></html>`);
    w.document.close();
  }

  async function changeStatus(next: OrderStatus) {
    const prev = status;
    setStatus(next);
    const { error } = await supabase.from("orders").update({ status: next }).eq("id", order.id);
    if (error) { setStatus(prev); toast.error(error.message); return; }
    toast.success(`Status: ${STATUS_LABEL[next]}`);
    if (next === "shipped" && !courier.trim() && !tracking.trim()) toast.message("Tip: add the courier and tracking number so the customer can follow the parcel.");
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
          {next && <Button size="sm" onClick={() => changeStatus(next)}>Mark as {STATUS_LABEL[next]}</Button>}
          <Button size="sm" variant="outline" onClick={printSlip}><Printer /> Packing slip</Button>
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
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="text-xs text-muted-foreground">{i.sku} · {i.size ? `Size ${i.size}` : "No size chosen: confirm on call"} · {rs(i.unit_price)} × {i.quantity}</p></div>
                <span>{rs(i.unit_price * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t border-border p-4 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{rs(order.subtotal)}</dd></div>
            {order.discount > 0 && <div className="flex justify-between text-primary"><dt>{order.discount_label || "Discount"}{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt><dd>− {rs(order.discount)}</dd></div>}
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
            {history.data && <p className={`mt-3 border-t border-border pt-3 text-xs ${history.data.cancelled > history.data.delivered ? "text-destructive" : "text-muted-foreground"}`}>{history.data.total === 0 ? "First order from this phone number." : `Earlier orders from this number: ${history.data.total} (${history.data.delivered} delivered, ${history.data.cancelled} cancelled).`}</p>}
            {order.user_id ? <p className="mt-1 text-xs text-muted-foreground">Signed-in customer</p> : <p className="mt-1 text-xs text-muted-foreground">Guest order</p>}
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
            <h2 className="text-lg text-primary">Message to customer</h2>
            <p className="text-xs text-muted-foreground">Shown on the customer's order page (Track Order and My Orders).</p>
            <div className="mt-3 flex flex-wrap gap-2">{templates.map(([label, text]) => <button key={label} type="button" onClick={() => setMsg(text)} className="border border-border px-2 py-1 text-xs text-muted-foreground hover:text-primary">{label}</button>)}</div>
            <Textarea className="mt-3" rows={3} maxLength={600} placeholder="Write an update for the customer" value={msg} onChange={(e) => setMsg(e.target.value)} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled={msgBusy || !msg.trim()} onClick={sendMessage}><Send /> {msgBusy ? "Sending…" : "Send to order page"}</Button>
              <Button asChild size="sm" variant="outline" className={msg.trim() ? "" : "pointer-events-none opacity-50"}><a href={waUrl(toDigits(order.phone), msg.trim())} target="_blank" rel="noreferrer"><MessageCircle /> Send on WhatsApp</a></Button>
            </div>
            {order.order_messages.length > 0 && <ul className="mt-4 space-y-2 border-t border-border pt-3 text-sm">{[...order.order_messages].reverse().map((m) => <li key={m.id}><p>{m.body}</p><p className="text-xs text-muted-foreground">{orderDate(m.created_at)}</p></li>)}</ul>}
          </section>
          <section className="border border-border bg-card p-4">
            <h2 className="text-lg text-primary">Timeline</h2>
            <div className="mt-4"><OrderTimeline status={status} history={order.order_status_history} /></div>
          </section>
          <section className="border border-border bg-card p-4">
            <h2 className="text-lg text-primary">Internal note</h2>
            <p className="text-xs text-muted-foreground">Private. Customers never see this. Use "Message to customer" to write to them.</p>
            <Textarea className="mt-3" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button className="mt-3" size="sm" disabled={busy || note.trim() === (order.admin_note ?? "")} onClick={saveNote}>{busy ? "Saving…" : "Save note"}</Button>
          </section>
        </div>
      </div>
    </div>
  );
}
