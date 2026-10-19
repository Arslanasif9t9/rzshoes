import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminOrdersQuery, rs } from "@/lib/admin-orders";
import { marketingQuery, type MarketingSettings, type Tier } from "@/lib/rewards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TierBadge } from "@/components/tier-badge";

export const Route = createFileRoute("/_authenticated/admin/marketing")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOrdersQuery),
  component: Marketing,
});

const selectCls = "h-10 w-full border border-border bg-background px-3 text-sm";
function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="border border-border bg-card p-5 sm:p-6"><h2 className="text-xl text-primary">{title}</h2>{hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}<div className="mt-5">{children}</div></section>;
}
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

// ---------------------------------------------------------------- offers
function OffersForm() {
  const qc = useQueryClient();
  const { data: m } = useQuery(marketingQuery);
  if (!m) return <p className="text-sm text-muted-foreground">Loading…</p>;
  return <Offers key={m.updated_at} m={m} onSaved={() => qc.invalidateQueries({ queryKey: ["marketing-settings"] })} />;
}
function Offers({ m, onSaved }: { m: MarketingSettings; onSaved: () => void }) {
  const [loyalty, setLoyalty] = useState(m.loyalty_enabled);
  const [wOn, setWOn] = useState(m.welcome_enabled);
  const [wAmt, setWAmt] = useState(String(m.welcome_amount));
  const [wMin, setWMin] = useState(String(m.welcome_min_order));
  const [rOn, setROn] = useState(m.referral_enabled);
  const [rFriend, setRFriend] = useState(String(m.referral_friend_amount));
  const [rReward, setRReward] = useState(String(m.referral_reward_amount));
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    const vals = [num(wAmt), num(wMin), num(rFriend), num(rReward)];
    if (vals.some((v) => !Number.isInteger(v) || v < 0)) { toast.error("Amounts must be whole numbers, 0 or more."); return; }
    setBusy(true);
    const { error } = await supabase.from("marketing_settings").update({ loyalty_enabled: loyalty, welcome_enabled: wOn, welcome_amount: vals[0]!, welcome_min_order: vals[1]!, referral_enabled: rOn, referral_friend_amount: vals[2]!, referral_reward_amount: vals[3]! }).eq("id", 1);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Offers saved");
    onSaved();
  }
  const row = "flex items-center justify-between gap-4";
  return (
    <form onSubmit={save} className="grid max-w-xl gap-6">
      <div className="grid gap-3"><div className={row}><div><p className="font-medium">Loyalty badges</p><p className="text-xs text-muted-foreground">Signed-in customers earn badges and the rewards set below.</p></div><Switch checked={loyalty} onCheckedChange={setLoyalty} aria-label="Loyalty badges" /></div></div>
      <div className="grid gap-3 border-t border-border pt-5">
        <div className={row}><div><p className="font-medium">Welcome offer</p><p className="text-xs text-muted-foreground">Discount on a customer's first order (new phone number).</p></div><Switch checked={wOn} onCheckedChange={setWOn} aria-label="Welcome offer" /></div>
        <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="wamt">Discount (Rs.)</Label><Input id="wamt" inputMode="numeric" value={wAmt} onChange={(e) => setWAmt(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="wmin">Minimum order (Rs.)</Label><Input id="wmin" inputMode="numeric" value={wMin} onChange={(e) => setWMin(e.target.value)} /></div></div>
      </div>
      <div className="grid gap-3 border-t border-border pt-5">
        <div className={row}><div><p className="font-medium">Friend referral</p><p className="text-xs text-muted-foreground">Customers share a code. The friend gets a discount on the first order. After that order is delivered, the customer gets a reward coupon.</p></div><Switch checked={rOn} onCheckedChange={setROn} aria-label="Friend referral" /></div>
        <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="rf">Friend discount (Rs.)</Label><Input id="rf" inputMode="numeric" value={rFriend} onChange={(e) => setRFriend(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="rr">Reward coupon (Rs.)</Label><Input id="rr" inputMode="numeric" value={rReward} onChange={(e) => setRReward(e.target.value)} /></div></div>
      </div>
      <p className="text-xs text-muted-foreground">One discount per order: if several apply, the customer gets the biggest one automatically. Welcome and referral are off until you switch them on.</p>
      <Button type="submit" disabled={busy} className="w-fit">{busy ? "Saving…" : "Save offers"}</Button>
    </form>
  );
}

// ---------------------------------------------------------------- tiers
const tiersAdminQuery = { queryKey: ["admin", "tiers"], queryFn: async () => { const { data, error } = await supabase.from("loyalty_tiers").select("*").order("min_orders"); if (error) throw error; return data as Tier[]; } };

function TierRow({ t, onChanged }: { t: Tier; onChanged: () => void }) {
  const [name, setName] = useState(t.name);
  const [min, setMin] = useState(String(t.min_orders));
  const [kind, setKind] = useState(t.reward_kind);
  const [val, setVal] = useState(String(t.reward_value));
  const [color, setColor] = useState(t.color);
  const [active, setActive] = useState(t.is_active);
  const [busy, setBusy] = useState(false);
  async function save() {
    const minN = num(min), valN = kind === "percent" ? num(val) : 0;
    if (name.trim().length < 1) { toast.error("Give the badge a name."); return; }
    if (!Number.isInteger(minN) || minN < 1) { toast.error("Orders needed must be 1 or more."); return; }
    if (kind === "percent" && (!Number.isInteger(valN) || valN < 1 || valN > 100)) { toast.error("Percent must be between 1 and 100."); return; }
    setBusy(true);
    const { error } = await supabase.from("loyalty_tiers").update({ name: name.trim(), min_orders: minN, reward_kind: kind, reward_value: valN, color, is_active: active }).eq("id", t.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Badge saved");
    onChanged();
  }
  async function remove() {
    if (!window.confirm(`Delete the ${t.name} badge?`)) return;
    const { error } = await supabase.from("loyalty_tiers").delete().eq("id", t.id);
    if (error) { toast.error(error.message); return; }
    onChanged();
  }
  return (
    <div className="grid gap-3 border border-border p-3 sm:grid-cols-[1fr_6rem_9rem_5rem_3rem_auto] sm:items-end">
      <div className="space-y-1"><Label>Badge name</Label><Input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></div>
      <div className="space-y-1"><Label>Orders needed</Label><Input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></div>
      <div className="space-y-1"><Label>Reward</Label><select className={selectCls} value={kind} onChange={(e) => setKind(e.target.value)}><option value="percent">Percent off</option><option value="free_delivery">Free delivery</option><option value="none">Badge only</option></select></div>
      <div className="space-y-1"><Label>{kind === "percent" ? "Percent" : "—"}</Label><Input inputMode="numeric" disabled={kind !== "percent"} value={kind === "percent" ? val : ""} onChange={(e) => setVal(e.target.value)} /></div>
      <div className="space-y-1"><Label>Colour</Label><input type="color" aria-label="Badge colour" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-full cursor-pointer border border-border bg-background" /></div>
      <div className="flex items-center gap-2"><Switch checked={active} onCheckedChange={setActive} aria-label="Badge active" /><Button size="sm" disabled={busy} onClick={save}>Save</Button><Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete badge" onClick={remove}><Trash2 /></Button></div>
    </div>
  );
}

function TiersSection() {
  const qc = useQueryClient();
  const tiers = useQuery(tiersAdminQuery);
  const changed = () => { void qc.invalidateQueries({ queryKey: ["admin", "tiers"] }); void qc.invalidateQueries({ queryKey: ["loyalty-tiers"] }); };
  async function add() {
    const next = Math.max(0, ...(tiers.data ?? []).map((t) => t.min_orders)) + 3;
    const { error } = await supabase.from("loyalty_tiers").insert({ name: "New badge", min_orders: next, reward_kind: "percent", reward_value: 5 });
    if (error) { toast.error(error.message); return; }
    changed();
  }
  return (
    <div className="grid gap-3">
      {tiers.data?.map((t) => <TierRow key={`${t.id}-${t.created_at}`} t={t} onChanged={changed} />)}
      {tiers.data && tiers.data.length === 0 && <p className="text-sm text-muted-foreground">No badges yet.</p>}
      <div className="flex flex-wrap items-center gap-3"><Button size="sm" variant="outline" onClick={add}><Plus /> Add badge</Button>{tiers.data?.filter((t) => t.is_active).map((t) => <TierBadge key={t.id} name={t.name} color={t.color} />)}</div>
      <p className="text-xs text-muted-foreground">Only delivered orders count. The reward applies automatically at checkout for signed-in customers.</p>
    </div>
  );
}

// ---------------------------------------------------------------- coupons
type Coupon = import("@/integrations/supabase/types").Tables<"coupons">;
const couponsQuery = { queryKey: ["admin", "coupons"], queryFn: async () => { const { data, error } = await supabase.from("coupons").select("*").order("created_at", { ascending: false }); if (error) throw error; return data as Coupon[]; } };
const describe = (c: Coupon) => (c.kind === "percent" ? `${c.value}% off${c.max_discount != null ? ` (max ${rs(c.max_discount)})` : ""}` : c.kind === "fixed" ? `${rs(c.value)} off` : "Free delivery");

function CouponsSection() {
  const qc = useQueryClient();
  const { data: orders } = useSuspenseQuery(adminOrdersQuery);
  const coupons = useQuery(couponsQuery);
  const [f, setF] = useState({ code: "", kind: "percent", value: "10", min: "0", max: "", ends: "", limit: "", per: "1", note: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
  const used = (code: string) => orders.filter((o) => o.coupon_code.toUpperCase() === code.toUpperCase() && o.status !== "cancelled").length;

  async function create(e: FormEvent) {
    e.preventDefault();
    const code = f.code.trim();
    const value = f.kind === "free_delivery" ? 0 : num(f.value);
    if (!/^[A-Za-z0-9_-]{3,30}$/.test(code)) { toast.error("Code: 3 to 30 letters, numbers, - or _ (no spaces)."); return; }
    if (f.kind !== "free_delivery" && (!Number.isInteger(value) || value < 1 || (f.kind === "percent" && value > 100))) { toast.error(f.kind === "percent" ? "Percent must be 1 to 100." : "Enter the discount amount."); return; }
    const min = f.min.trim() === "" ? 0 : num(f.min), per = f.per.trim() === "" ? 1 : num(f.per);
    const max = f.max.trim() === "" ? null : num(f.max), limit = f.limit.trim() === "" ? null : num(f.limit);
    if ([min, per].some((v) => !Number.isInteger(v) || v < 0) || per < 1 || (max !== null && !Number.isInteger(max)) || (limit !== null && (!Number.isInteger(limit) || limit < 1))) { toast.error("Check the numbers: they must be whole numbers."); return; }
    setBusy(true);
    const { error } = await supabase.from("coupons").insert({ code, kind: f.kind, value, min_order: min, max_discount: f.kind === "percent" ? max : null, ends_at: f.ends ? new Date(`${f.ends}T23:59:59`).toISOString() : null, usage_limit: limit, per_customer_limit: per, note: f.note.trim() });
    setBusy(false);
    if (error) { toast.error(/duplicate|unique/i.test(error.message) ? "That code already exists." : error.message); return; }
    toast.success(`Coupon ${code.toUpperCase()} created`);
    setF({ code: "", kind: "percent", value: "10", min: "0", max: "", ends: "", limit: "", per: "1", note: "" });
    void refresh();
  }
  async function toggle(c: Coupon) {
    const { error } = await supabase.from("coupons").update({ is_active: !c.is_active }).eq("id", c.id);
    if (error) toast.error(error.message); else void refresh();
  }
  async function remove(c: Coupon) {
    if (!window.confirm(`Delete coupon ${c.code}?`)) return;
    const { error } = await supabase.from("coupons").delete().eq("id", c.id);
    if (error) toast.error(error.message); else void refresh();
  }

  return (
    <div className="grid gap-6">
      <form onSubmit={create} className="grid gap-3 border border-border p-4 sm:grid-cols-3">
        <div className="space-y-1"><Label htmlFor="cc">Code</Label><Input id="cc" placeholder="EID20" maxLength={30} value={f.code} onChange={set("code")} required /></div>
        <div className="space-y-1"><Label htmlFor="ck">Type</Label><select id="ck" className={selectCls} value={f.kind} onChange={set("kind")}><option value="percent">Percent off</option><option value="fixed">Fixed amount off</option><option value="free_delivery">Free delivery</option></select></div>
        <div className="space-y-1"><Label htmlFor="cv">{f.kind === "percent" ? "Percent" : "Amount (Rs.)"}</Label><Input id="cv" inputMode="numeric" disabled={f.kind === "free_delivery"} value={f.kind === "free_delivery" ? "" : f.value} onChange={set("value")} /></div>
        <div className="space-y-1"><Label htmlFor="cm">Minimum order (Rs.)</Label><Input id="cm" inputMode="numeric" value={f.min} onChange={set("min")} /></div>
        <div className="space-y-1"><Label htmlFor="cx">Max discount (Rs., percent only)</Label><Input id="cx" inputMode="numeric" disabled={f.kind !== "percent"} placeholder="No limit" value={f.max} onChange={set("max")} /></div>
        <div className="space-y-1"><Label htmlFor="ce">Last day (optional)</Label><Input id="ce" type="date" value={f.ends} onChange={set("ends")} /></div>
        <div className="space-y-1"><Label htmlFor="cl">Total uses allowed</Label><Input id="cl" inputMode="numeric" placeholder="Unlimited" value={f.limit} onChange={set("limit")} /></div>
        <div className="space-y-1"><Label htmlFor="cp">Uses per customer</Label><Input id="cp" inputMode="numeric" value={f.per} onChange={set("per")} /></div>
        <div className="space-y-1"><Label htmlFor="cn">Note (private)</Label><Input id="cn" maxLength={200} value={f.note} onChange={set("note")} /></div>
        <div className="sm:col-span-3"><Button type="submit" disabled={busy}><Plus /> {busy ? "Creating…" : "Create coupon"}</Button></div>
      </form>
      <div className="divide-y divide-border border border-border">
        {coupons.data?.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No coupons yet.</p>}
        {coupons.data?.map((c) => {
          const expired = c.ends_at && new Date(c.ends_at).getTime() < Date.now();
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-medium tracking-wider">{c.code.toUpperCase()} {c.owner_user_id && <span className="ml-1 text-xs font-normal text-primary">referral reward</span>}{expired && <span className="ml-1 text-xs font-normal text-destructive">expired</span>}</p>
                <p className="text-xs text-muted-foreground">{describe(c)}{c.min_order ? ` · min ${rs(c.min_order)}` : ""}{c.ends_at ? ` · until ${new Date(c.ends_at).toLocaleDateString("en-PK")}` : ""} · {c.per_customer_limit} per customer{c.note ? ` · ${c.note}` : ""}</p>
              </div>
              <p className="text-xs text-muted-foreground">Used {used(c.code)}{c.usage_limit ? ` of ${c.usage_limit}` : ""}</p>
              <Switch checked={c.is_active} onCheckedChange={() => void toggle(c)} aria-label={`${c.code} active`} />
              <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Delete ${c.code}`} onClick={() => void remove(c)}><Trash2 /></Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- referrals
function ReferralsSection() {
  const r = useQuery({ queryKey: ["admin", "referrals"], queryFn: async () => { const { data, error } = await supabase.from("referrals").select("status"); if (error) throw error; return data ?? []; } });
  const pending = (r.data ?? []).filter((x) => x.status === "pending").length;
  const rewarded = (r.data ?? []).filter((x) => x.status === "rewarded").length;
  return <div className="grid max-w-md grid-cols-3 gap-3 text-center">{[["Friends referred", pending + rewarded], ["Waiting for delivery", pending], ["Rewards given", rewarded]].map(([l, v]) => <div key={l as string} className="border border-border p-3"><p className="text-2xl text-primary">{v as number}</p><p className="text-xs text-muted-foreground">{l as string}</p></div>)}</div>;
}

function Marketing() {
  return (
    <div>
      <h1 className="text-3xl text-primary">Marketing</h1>
      <p className="text-sm text-muted-foreground">Reward customers and bring them back. You control every offer here.</p>
      <div className="mt-6 grid gap-6">
        <Section title="Offers" hint="Turn offers on or off and set the amounts."><OffersForm /></Section>
        <Section title="Loyalty badges" hint="Badges customers earn by receiving orders, with an automatic reward."><TiersSection /></Section>
        <Section title="Coupons" hint="Codes customers type in their bag or at checkout."><CouponsSection /></Section>
        <Section title="Referrals"><ReferralsSection /></Section>
      </div>
    </div>
  );
}
