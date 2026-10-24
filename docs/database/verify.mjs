import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

// Checks migrations 0000-0008 on a real Postgres engine (PGlite) with stand-ins for Supabase auth/roles/products,
// then tests the security rules (RLS), place_order, track_order, the status-history trigger and the backfill.
// Run from the repo root:  npm i --no-save @electric-sql/pglite  &&  node docs/database/verify.mjs
// Update this script whenever a new migration is added. It does not touch the real database.
const MIG = new URL("../../drizzle/migrations/", import.meta.url).pathname;
const db = new PGlite();
let failed = 0;
const check = (c, msg) => { console.log((c ? "PASS " : "FAIL ") + msg); if (!c) failed++; };
const as = async (role, sub) => {
  await db.exec("RESET ROLE");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? ""]);
  if (role) await db.exec(`SET ROLE ${role}`);
};
const tryq = async (sql, params) => { try { return { r: await db.query(sql, params) }; } catch (e) { return { e: e.message }; } };

// Stand-ins for what Lovable/Supabase provide (Phase 2 objects + auth)
const BOOT = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
  create type public.app_role as enum ('admin','user');
  create table public.user_roles(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, role public.app_role not null);
  create function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
  create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
  create table public.products(id uuid primary key default gen_random_uuid(), sku text unique not null, name text not null, price int not null, sale_price int, stock_quantity int not null default 10, is_published boolean not null default true);
  create table public.product_images(id uuid primary key default gen_random_uuid(), product_id uuid references public.products(id), image_url text, sort_order int default 0);
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant select on public.products, public.product_images to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant execute on function public.has_role(uuid, public.app_role) to anon, authenticated;
  insert into public.products(sku,name,price,sale_price) values ('RZ-1','Black Bow Heel',2650,null),('RZ-2','Ruby Heel',3400,2850);
  insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin@x.pk'),('22222222-2222-4222-8222-222222222222','buyer@x.pk'),('33333333-3333-4333-8333-333333333333','other@x.pk');
  insert into public.user_roles(user_id,role) values ('11111111-1111-4111-8111-111111111111','admin');
`;
await db.exec(BOOT);
const ADMIN = "11111111-1111-4111-8111-111111111111", BUYER = "22222222-2222-4222-8222-222222222222", OTHER = "33333333-3333-4333-8333-333333333333";

for (const f of ["0000_orders.sql", "0001_store_settings.sql"]) await db.exec(readFileSync(MIG + f, "utf8"));
// an order that exists BEFORE tracking migration (tests the backfill)
await db.exec(`insert into orders(customer_name,phone,city,address,subtotal,total,status) values ('Old Buyer','0300 1112223','Narowal','Old street 1',1000,1250,'confirmed')`);
for (const f of ["0002_store_contact.sql", "0003_customer_accounts.sql", "0004_order_tracking.sql", "0005_growth.sql", "0006_support_chat.sql", "0007_chat_block.sql", "0008_ai_reply.sql"]) {
  try { await db.exec(readFileSync(MIG + f, "utf8")); check(true, `${f} runs without errors`); }
  catch (e) { check(false, `${f}: ${e.message}`); }
}
for (const f of ["0002_store_contact.sql", "0003_customer_accounts.sql", "0004_order_tracking.sql", "0005_growth.sql", "0006_support_chat.sql", "0007_chat_block.sql", "0008_ai_reply.sql"]) {
  try { await db.exec(readFileSync(MIG + f, "utf8")); check(true, `${f} can be run a second time without errors`); }
  catch (e) { check(false, `${f} (second run): ${e.message}`); }
}

// backfill
const bf = await db.query("select status from order_status_history order by created_at");
check(bf.rows.map(r => r.status).join() === "pending,confirmed", "backfill: old confirmed order has pending + confirmed history");

// store settings
const ss = (await db.query("select * from store_settings")).rows[0];
check(ss.contact_number === "923700180095" && ss.delivery_fee === 250 && ss.free_delivery_threshold === 5000, "store_settings defaults intact");

// guest order
await as("anon");
const g = await tryq(`select place_order('{"name":"Guest Girl","phone":"0300 7654321","city":"Lahore","address":"House 5, Street 2"}'::jsonb, '[{"sku":"RZ-1","size":"38","quantity":3}]'::jsonb) as n`);
check(g.r?.rows[0].n === "RZ1002", "guest place_order works: " + (g.r?.rows[0].n ?? g.e));
const guestOrder = await (async () => { await as(null); return (await db.query("select * from orders where order_number='RZ1002'")).rows[0]; })();
check(guestOrder.user_id === null && guestOrder.subtotal === 7950 && guestOrder.delivery_fee === 0 && guestOrder.total === 7950, "guest order: user_id null, 3x2650=7950, free delivery");

// anon cannot read orders directly
await as("anon");
const anonRead = await tryq("select * from orders");
check(anonRead.e && /permission denied/i.test(anonRead.e), "anon cannot read orders table");

// track_order
const t1 = (await db.query("select track_order('rz1002', '+92 300 7654321') as t")).rows[0].t;
check(t1 && t1.order_number === "RZ1002" && t1.items.length === 1 && t1.history.length === 1 && t1.status === "pending", "track_order: right number + phone (different format) returns order with item and history");
const t2 = (await db.query("select track_order('RZ1002', '0300 0000000') as t")).rows[0].t;
check(t2 === null, "track_order: wrong phone returns null");
const t3 = (await db.query("select track_order('RZ1002', '123') as t")).rows[0].t;
check(t3 === null, "track_order: short phone returns null");
check(t1 && !("phone" in t1) && !("address" in t1) && !("customer_name" in t1), "track_order does not leak phone/address/name");

// signed-in customer order
await as("authenticated", BUYER);
const b = await tryq(`select place_order('{"name":"Buyer","phone":"0301 1234567","city":"Narowal","address":"Mohalla 9 Narowal"}'::jsonb, '[{"sku":"RZ-2","size":"40","quantity":1}]'::jsonb) as n`);
check(b.r?.rows[0].n === "RZ1003", "signed-in place_order works: " + (b.r?.rows[0].n ?? b.e));
const mine = await tryq("select order_number, user_id, total, delivery_fee from orders");
check(mine.r?.rows.length === 1 && mine.r.rows[0].user_id === BUYER && mine.r.rows[0].total === 2850 + 250, "customer sees only own order (sale price 2850 + 250 delivery)");
const myItems = await tryq("select * from order_items");
check(myItems.r?.rows.length === 1, "customer sees only own order items");
const myHist = await tryq("select status from order_status_history");
check(myHist.r?.rows.length === 1, "customer sees only own history");
const upd = await tryq("update orders set status='delivered' where user_id = auth.uid() returning id");
check((upd.r?.rows.length ?? 0) === 0 || upd.e, "customer cannot change order status");
const stU = await tryq("update store_settings set delivery_fee = 1 returning id");
check((stU.r?.rows.length ?? 0) === 0 || stU.e, "customer cannot change store settings");

// other customer sees nothing
await as("authenticated", OTHER);
const oth = await tryq("select * from orders");
check(oth.r?.rows.length === 0, "other customer sees no orders");

// profiles
await as("authenticated", BUYER);
const p1 = await tryq(`insert into profiles(user_id, full_name) values ('${BUYER}','Buyer')`);
check(!p1.e, "customer can create own profile: " + (p1.e ?? "ok"));
const p2 = await tryq(`insert into profiles(user_id, full_name) values ('${OTHER}','Hacker')`);
check(!!p2.e, "customer cannot create someone else's profile");
const p3 = await tryq(`insert into profiles(user_id, full_name, city) values ('${BUYER}','Buyer 2','Lahore') on conflict (user_id) do update set full_name=excluded.full_name, city=excluded.city`);
check(!p3.e, "profile upsert (used by app) works: " + (p3.e ?? "ok"));
await as("authenticated", OTHER);
const p4 = await tryq("select * from profiles");
check(p4.r?.rows.length === 0, "other customer cannot read buyer's profile");

// admin
await as("authenticated", ADMIN);
const all = await tryq("select count(*)::int c from orders");
check(all.r?.rows[0].c === 3, "admin sees all 3 orders");
const ship = await tryq(`update orders set status='shipped', courier='TCS', tracking_number='TCS123' where order_number='RZ1003' returning order_number`);
check(ship.r?.rows.length === 1, "admin can update status/courier/tracking: " + (ship.e ?? "ok"));
const hist = await tryq("select h.status from order_status_history h join orders o on o.id=h.order_id where o.order_number='RZ1003' order by h.created_at, h.id");
check(hist.r?.rows.map(r => r.status).join() === "pending,shipped", "status change wrote history automatically: " + (hist.e ?? hist.r?.rows.map(r => r.status).join()));
const admHistAll = await tryq("select count(*)::int c from order_status_history");
check(admHistAll.r?.rows[0].c === 5, "admin can read all history rows");
const noteOnly = await tryq(`update orders set admin_note='called' where order_number='RZ1003' returning id`);
const h2 = await tryq("select count(*)::int c from order_status_history");
check(noteOnly.r?.rows.length === 1 && h2.r?.rows[0].c === 5, "non-status update does not add history");
const stA = await tryq("update store_settings set contact_number='923015551234', delivery_fee=300, free_delivery_threshold=null returning id");
check(stA.r?.rows.length === 1, "admin can update store settings: " + (stA.e ?? "ok"));
const bad = await tryq("update store_settings set contact_number='abc'");
check(!!bad.e, "invalid contact number rejected by CHECK");

// new settings applied by place_order
await as("anon");
const g2 = await tryq(`select place_order('{"name":"Guest Two","phone":"0300 5550000","city":"Narowal","address":"Some address here"}'::jsonb, '[{"sku":"RZ-1","size":"38","quantity":4}]'::jsonb) as n`);
await as(null);
const o4 = (await db.query("select subtotal, delivery_fee, total from orders where order_number=$1", [g2.r?.rows[0].n])).rows[0];
check(o4.subtotal === 10600 && o4.delivery_fee === 300 && o4.total === 10900, "place_order uses admin's new delivery rule (fee 300, no free delivery)");

// validation + unknown product
await as("anon");
const v1 = await tryq(`select place_order('{"name":"A","phone":"1","city":"x","address":"y"}'::jsonb, '[]'::jsonb)`);
check(!!v1.e, "invalid customer data rejected");
const v2 = await tryq(`select place_order('{"name":"Guest Two","phone":"0300 5550000","city":"Narowal","address":"Some address here"}'::jsonb, '[{"sku":"NOPE","size":"38","quantity":1}]'::jsonb)`);
check(v2.e && /no longer available/.test(v2.e), "unknown product rejected");
await as(null);
const cnt = (await db.query("select count(*)::int c from orders")).rows[0].c;
check(cnt === 4, "failed orders leave no rows behind (4 orders total)");


// ---------------- 0005: stock, coupons, tiers, referral, claim/cancel, wishlist ----------------
const Q = async (items, coupon, phone) => (await db.query("select quote_order($1::jsonb, $2, $3) as q", [JSON.stringify(items), coupon ?? null, phone ?? null])).rows[0].q;
const place = (name, phone, items, coupon) => tryq("select place_order($1::jsonb, $2::jsonb, $3) as n", [JSON.stringify({ name, phone, city: "Narowal", address: "House 1, Street 2" }), JSON.stringify(items), coupon ?? null]);
const stock = async (sku) => { await as(null); return (await db.query("select stock_quantity s from products where sku=$1", [sku])).rows[0].s; };
const RZ1 = (q = 1) => [{ sku: "RZ-1", size: "", quantity: q }], RZ2 = (q = 1) => [{ sku: "RZ-2", quantity: q }];

// stock: RZ-1 started at 10, RZ1002 took 3 and the "Guest Two" order took 4 -> 3 left
check((await stock("RZ-1")) === 3, "stock was reduced by earlier orders (3 left)");
await as("anon");
const s1 = await place("Stock Test", "0300 9990001", RZ1(5));
check(s1.e && /Only 3 left/.test(s1.e), "ordering more than the stock is refused: " + (s1.e ?? "no error"));
check((await stock("RZ-1")) === 3, "refused order did not change stock");
await as("anon");
const s2 = await place("Stock Test", "0300 9990001", RZ1(3));
check(!s2.e, "ordering exactly the remaining stock works: " + (s2.e ?? "ok"));
check((await stock("RZ-1")) === 0, "stock is now 0");
await as("anon");
const s3 = await place("Stock Test", "0300 9990002", RZ1(1));
check(s3.e && /sold out/.test(s3.e), "sold-out product refused: " + (s3.e ?? "no error"));
await as(null);
await db.query("update orders set status='cancelled' where order_number=$1", [s2.r.rows[0].n]);
check((await stock("RZ-1")) === 3, "cancelling an order puts the stock back");
await db.query("update orders set status='cancelled' where order_number='RZ1001'");
check((await stock("RZ-1")) === 3, "cancelling an order from before stock control does not add fake stock");
await db.query("update products set stock_quantity = 100");

// quote without any offer
await as("anon");
const q0 = await Q(RZ2(1), null, "0300 1111111");
check(q0.subtotal === 2850 && q0.discount === 0 && q0.delivery_fee === 300 && q0.total === 3150 && q0.problems.length === 0, "quote: plain order = 2850 + 300 delivery");
await as(null); await db.query("update products set stock_quantity = 5 where sku = 'RZ-2'"); await as("anon");
const q1 = await Q([{ sku: "RZ-2", quantity: 10 }], null, null);
await as(null); await db.query("update products set stock_quantity = 100 where sku = 'RZ-2'"); await as("anon");
check(q1.problems.length === 1 && q1.problems[0].reason === "stock", "quote: reports a stock problem instead of failing");

// coupons are invisible to customers
await as(null);
await db.query("update store_settings set free_delivery_threshold = 5000, delivery_fee = 250");
await as("authenticated", ADMIN);
const cIns = await tryq(`insert into coupons(code, kind, value, min_order) values ('SAVE10','percent',10,1000),('FIX100','fixed',100,0),('SHIP','free_delivery',0,0),('OLD','fixed',50,0)`);
check(!cIns.e, "admin can create coupons: " + (cIns.e ?? "ok"));
const cDup = await tryq(`insert into coupons(code, kind, value) values ('save10','fixed',5)`);
check(!!cDup.e, "coupon codes are unique ignoring case");
const cBad = await tryq(`insert into coupons(code, kind, value) values ('BAD','percent',150)`);
check(!!cBad.e, "percent above 100 rejected");
await db.query("update coupons set ends_at = now() - interval '1 day' where code = 'OLD'");
await as("anon");
const cAnon = await tryq("select * from coupons");
check(cAnon.e && /permission denied/i.test(cAnon.e), "anon cannot read coupons");
await as("authenticated", BUYER);
check((await tryq("select * from coupons")).r?.rows.length === 0, "customer cannot read admin coupons");

await as("anon");
const c1 = await Q(RZ2(1), "save10", "0300 2222222");
check(c1.coupon_ok && c1.discount === 285 && c1.total === 2850 - 285 + 250 && /SAVE10/.test(c1.discount_label), "percent coupon works (case-insensitive): 10% of 2850 = 285");
const c2 = await Q(RZ2(1), "NOPE", "0300 2222222");
check(c2.coupon_ok === false && c2.discount === 0, "unknown coupon rejected");
check((await Q(RZ2(1), "OLD", null)).coupon_ok === false, "expired coupon rejected");
const cMin = await Q([{ sku: "RZ-1", quantity: 1 }], "SAVE10", null);
check(cMin.coupon_ok === true, "minimum 1000 met by 2650");
const cMin2 = await Q(RZ2(1), "SAVE10", null);
await as(null); await db.query("update coupons set min_order = 5000 where code = 'SAVE10'"); await as("anon");
check((await Q(RZ2(1), "SAVE10", null)).coupon_ok === false, "minimum order is enforced");
await as(null); await db.query("update coupons set min_order = 1000 where code = 'SAVE10'"); await as("anon");
const cShip = await Q(RZ2(1), "SHIP", null);
check(cShip.coupon_ok && cShip.delivery_fee === 0 && cShip.total === 2850, "free-delivery coupon removes the fee");
const cShip2 = await Q(RZ2(2), "SHIP", null);
check(cShip2.delivery_fee === 0 && /already free/.test(cShip2.coupon_message), "free-delivery coupon says delivery is already free when it is");

// order with coupon, then per-customer limit
const o1 = await place("Coupon Girl", "0300 2222222", RZ2(1), "save10");
await as(null);
const co = (await db.query("select discount, coupon_code, total, discount_label from orders where order_number=$1", [o1.r?.rows[0].n])).rows[0];
check(co && co.discount === 285 && co.coupon_code === "SAVE10" && co.total === 2815, "placed order stores discount and coupon: " + JSON.stringify(co));
await as("anon");
check((await Q(RZ2(1), "SAVE10", "+92 300 2222222")).coupon_ok === false, "same phone cannot reuse a one-per-customer coupon");
check((await Q(RZ2(1), "SAVE10", "0300 3333333")).coupon_ok === true, "a different customer can use it");
const oBad = await place("Bad Coupon", "0300 4444444", RZ2(1), "NOPE");
check(oBad.e && /not valid/.test(oBad.e), "placing an order with a bad coupon is refused");

// welcome offer, tiers and best-offer-wins
await as("authenticated", ADMIN);
await db.query("update marketing_settings set welcome_enabled = true, welcome_amount = 200, welcome_min_order = 1000, referral_enabled = true");
await as("anon");
const w1 = await Q(RZ2(1), null, "0300 5550001");
check(w1.discount === 200 && w1.discount_label === "Welcome offer", "welcome offer on a first order");
const w2 = await Q(RZ2(1), null, "0300 2222222");
check(w2.discount === 0, "no welcome offer for a phone that already ordered");
const w3 = await Q(RZ2(1), "SAVE10", "0300 5550001");
check(w3.discount === 285 && /SAVE10/.test(w3.discount_label), "best offer wins: 10% (285) beats welcome (200)");
const w4 = await Q(RZ2(1), "FIX100", "0300 5550001");
check(w4.discount === 200 && w4.discount_label === "Welcome offer" && /better offer/.test(w4.coupon_message), "best offer wins: welcome (200) beats Rs.100 coupon, customer is told");
await as(null);
await db.query(`insert into orders(customer_name,phone,city,address,subtotal,total,status,user_id) values ('B','0301 1234567','x','addr addr',1000,1000,'delivered','${BUYER}'),('B','0301 1234567','x','addr addr',1000,1000,'delivered','${BUYER}')`);
await db.query("update orders set status='delivered' where order_number='RZ1003'");
await as("authenticated", BUYER);
const t1b = await Q(RZ2(1), null, "0301 1234567");
check(t1b.discount === 85 && /Silver member 3% off/.test(t1b.discount_label), "loyalty: 3 delivered orders = Silver 3% (" + t1b.discount_label + ")");
await as("authenticated", ADMIN);
await db.query("update marketing_settings set loyalty_enabled = false");
await as("authenticated", BUYER);
check((await Q(RZ2(1), null, "0301 1234567")).discount === 0, "loyalty can be switched off by the admin");
await as("authenticated", ADMIN);
await db.query("update marketing_settings set loyalty_enabled = true");

// referral
await as("authenticated", BUYER);
const rc1 = (await db.query("select my_referral_code() c")).rows[0].c, rc2 = (await db.query("select my_referral_code() c")).rows[0].c;
check(/^REF[0-9A-F]{6}$/.test(rc1) && rc1 === rc2, "referral code is created once: " + rc1);
await as("authenticated", BUYER);
const rSelf2 = await Q(RZ2(1), rc1, "0301 1234567");
check(rSelf2.coupon_ok === false && /own code/.test(rSelf2.coupon_message), "cannot use your own referral code");
await as("authenticated", OTHER);
const rF = await place("Friend", "0310 7770001", RZ2(1), rc1);
check(!rF.e, "friend can place an order with a referral code: " + (rF.e ?? "ok"));
await as(null);
const fo = (await db.query("select discount, discount_label, coupon_code from orders where order_number=$1", [rF.r?.rows[0].n])).rows[0];
check(fo.discount === 200 && fo.coupon_code === rc1, "friend got the referral discount");
check((await db.query("select count(*)::int c from referrals where status='pending'")).rows[0].c === 1, "referral recorded as pending");
await db.query("update orders set status='delivered' where order_number=$1", [rF.r.rows[0].n]);
check((await db.query("select count(*)::int c from referrals where status='rewarded'")).rows[0].c === 1, "referral becomes rewarded when the friend's order is delivered");
await as("authenticated", BUYER);
const rw = (await tryq("select code, kind, value from coupons")).r?.rows ?? [];
check(rw.length === 1 && rw[0].kind === "fixed" && rw[0].value === 200 && /^RWD/.test(rw[0].code), "referrer received a Rs.200 reward coupon: " + JSON.stringify(rw));
await as("authenticated", OTHER);
check(((await tryq("select * from coupons")).r?.rows.length ?? 1) === 0, "other customers cannot see the reward coupon");
await as("authenticated", BUYER);
const rwq = await Q(RZ2(1), rw[0].code, "0301 1234567");
check(rwq.coupon_ok && rwq.discount >= 200, "referrer can use the reward coupon (discount " + rwq.discount + ")");
await as("authenticated", OTHER);
check((await Q(RZ2(1), rw[0].code, "0310 7770001")).coupon_ok === false, "reward coupon cannot be used by someone else");

// claim_order
await as("authenticated", OTHER);
check((await db.query("select claim_order('RZ1002','0300 0000000') c")).rows[0].c === false, "claim with wrong phone fails");
check((await db.query("select claim_order('RZ1002','0300 7654321') c")).rows[0].c === true, "claim with order number + phone works");
check((await tryq("select order_number from orders where order_number='RZ1002'")).r?.rows.length === 1, "claimed order is now visible to its owner");
await as("authenticated", BUYER);
check((await db.query("select claim_order('RZ1002','0300 7654321') c")).rows[0].c === false, "an order already owned by someone else cannot be claimed");
await as("anon");
check((await tryq("select claim_order('RZ1002','0300 7654321')")).e !== undefined, "anon cannot call claim_order");

// cancel_order
await as("anon");
const cg = await place("Cancel Me", "0300 8880001", RZ2(2));
const stBefore = await stock("RZ-2");
await as("anon");
check((await db.query("select cancel_order($1, '0300 0000000') c", [cg.r.rows[0].n])).rows[0].c === false, "cancel with wrong phone fails");
check((await db.query("select cancel_order($1, '+92 300 8880001') c", [cg.r.rows[0].n])).rows[0].c === true, "guest cancels own pending order with number + phone");
await as(null);
const cs = (await db.query("select status from orders where order_number=$1", [cg.r.rows[0].n])).rows[0].status;
check(cs === "cancelled" && (await stock("RZ-2")) === stBefore + 2, "cancelled order restores stock");
check((await db.query("select count(*)::int c from order_messages m join orders o on o.id=m.order_id where o.order_number=$1", [cg.r.rows[0].n])).rows[0].c === 1, "customer cancellation leaves a message for the admin");
await as("anon");
const cShipped = await tryq("select cancel_order('RZ1003', '0301 1234567')");
check(cShipped.e && /no longer be cancelled/.test(cShipped.e), "delivered order cannot be cancelled online");

// messages + tracking output
await as("authenticated", ADMIN);
const mIns = await tryq("insert into order_messages(order_id, body) select id, 'Packed, shipping tomorrow' from orders where order_number='RZ1003'");
check(!mIns.e, "admin can write a message to a customer: " + (mIns.e ?? "ok"));
await as("authenticated", BUYER);
check((await tryq("select body from order_messages")).r?.rows.length === 1, "customer sees messages on own orders");
check((await tryq("insert into order_messages(order_id, body) select id, 'hack' from orders where order_number='RZ1003'")).e !== undefined, "customer cannot write messages");
await as("authenticated", OTHER);
check((await tryq("select body from order_messages m join orders o on o.id=m.order_id where o.order_number='RZ1003'")).r?.rows.length === 0, "other customers see no foreign messages");
await as("anon");
const trk = (await db.query("select track_order('RZ1003', '0301 1234567') t")).rows[0].t;
check(trk && trk.messages.length === 1 && trk.messages[0].body === "Packed, shipping tomorrow" && "discount" in trk, "track_order returns messages and discount");

// spam limit
await as(null);
await db.query("update orders set status='delivered' where phone_digits='0300999000' or phone_digits='3009990001'");
await as("anon");
let spamErr = null;
for (let i = 0; i < 6 && !spamErr; i++) { const r = await place("Spammer", "0300 6660001", RZ2(1)); if (r.e) spamErr = r.e; }
check(spamErr && /Too many orders/.test(spamErr), "more than 5 pending orders per hour from one phone is refused");

// wishlist
await as("authenticated", BUYER);
check(!(await tryq("insert into wishlist(user_id, sku) values ($1, 'RZ-1')", [BUYER])).e, "customer can save to own wishlist");
check((await tryq("insert into wishlist(user_id, sku) values ($1, 'RZ-2')", [OTHER])).e !== undefined, "customer cannot write into someone else's wishlist");
await as("authenticated", OTHER);
check((await tryq("select * from wishlist")).r?.rows.length === 0, "wishlists are private");
await as("anon");
check((await tryq("select * from wishlist")).e !== undefined, "anon cannot read wishlists");

// tiers + settings access
await as("anon");
check((await tryq("select name from loyalty_tiers order by min_orders")).r?.rows.map((r) => r.name).join() === "Silver,Gold,VIP", "default tiers Silver, Gold, VIP are public");
check(((await tryq("update loyalty_tiers set reward_value = 99 returning id")).r?.rows.length ?? 0) === 0, "anon cannot edit tiers");
check(((await tryq("update marketing_settings set welcome_amount = 9999 returning id")).r?.rows.length ?? 0) === 0, "anon cannot edit marketing settings");
await as("authenticated", ADMIN);
check((await tryq("update store_settings set announcement_enabled = true, announcement_text = 'Eid sale', social_instagram = 'https://instagram.com/rz' returning id")).r?.rows.length === 1, "admin can set announcement and social links");
check((await tryq("update loyalty_tiers set reward_value = 6 where name = 'Gold' returning id")).r?.rows.length === 1, "admin can edit tiers");
await as(null);
check((await db.query("select phone_digits from orders where order_number='RZ1002'")).rows[0].phone_digits === "3007654321", "phone_digits is the last 10 digits");

// ---------------- 0006: support chat ----------------
const asSuper = async (sql, p) => { await as(null); const r = await db.query(sql, p); await as("anon"); return r; };
await as("anon");
const IMG = "11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.jpg";
const st = (await db.query("select support_start('Sara','0301 5551234','Is this in size 38?','Product question','RZ-101','Crystal Party Heel','',$1) r", [IMG])).rows[0].r;
check(st.chat_id && st.token, "guest can start a chat");
const chatId = st.chat_id, tok = st.token;
check((await tryq("select support_start('S','0301 5551234','hi')")).e, "short name refused");
check((await tryq("select support_start('Sara','123','hi')")).e, "bad phone refused");
check((await tryq("select support_start('Sara','0301 5551234','')")).e, "empty message refused");
check((await tryq("select support_start('Sara','0301 5551234','x','','','','','../bad.jpg')")).e, "bad image path refused");
check((await tryq("select * from support_chats")).e || (await tryq("select * from support_chats")).r?.rows.length === 0, "anon cannot read chats table");
let chatG = (await db.query("select support_get($1,$2,false) r", [chatId, tok])).rows[0].r;
check(chatG.messages.length === 1 && chatG.messages[0].image_path === IMG && chatG.product_name === "Crystal Party Heel", "guest reads own chat with context + photo");
check((await db.query("select support_get($1,gen_random_uuid(),false) r", [chatId])).rows[0].r === null, "wrong token gets nothing");
check((await tryq("select support_send($1, gen_random_uuid(), 'hi')", [chatId])).e, "wrong token cannot send");
await db.query("select support_send($1,$2,'Hello?')", [chatId, tok]);
check((await asSuper("select unread_admin from support_chats where id=$1", [chatId])).rows[0].unread_admin === 2, "customer messages add to admin unread");
for (let i = 0; i < 8; i++) await db.query("select support_send($1,$2,'spam')", [chatId, tok]);
check((await tryq("select support_send($1,$2,'one more')", [chatId, tok])).e, "message rate limit (10 per minute)");
await as("authenticated", ADMIN);
check((await tryq("select count(*)::int c from support_chats")).r.rows[0].c >= 1, "admin sees chats");
check((await tryq("insert into support_messages(chat_id,sender,body) values ($1,'admin','We have 38 in stock') returning id", [chatId])).r?.rows.length === 1, "admin can reply");
check((await tryq("insert into support_messages(chat_id,sender,body) values ($1,'customer','fake') returning id", [chatId])).e, "admin cannot post as customer");
check((await tryq("update support_chats set unread_admin = 0, admin_read_at = now(), status = 'closed' where id = $1 returning id", [chatId])).r?.rows.length === 1, "admin can mark read and close");
await as("anon");
chatG = (await db.query("select support_get($1,$2,true) r", [chatId, tok])).rows[0].r;
check(chatG.unread === 0 && chatG.messages.some((m) => m.sender === "admin") && chatG.admin_read_at, "customer sees the reply, read state kept");
await asSuper("update support_messages set created_at = created_at - interval '5 minutes' where chat_id = $1 and sender = 'customer'", [chatId]);
await db.query("select support_send($1,$2,'Thanks!')", [chatId, tok]);
check((await asSuper("select status from support_chats where id=$1", [chatId])).rows[0].status === "open", "customer message reopens a closed chat");
await db.query("select support_start('Sara','0301 5551234','second')");
await db.query("select support_start('Sara','0301 5551234','third')");
check((await tryq("select support_start('Sara','0301 5551234','fourth')")).e, "max 3 open chats per phone per day");
await as("authenticated", OTHER);
check(((await tryq("select * from support_chats")).r?.rows.length ?? 0) === 0, "other signed-in customer cannot read chats");
check((await tryq("select support_send($1,gen_random_uuid(),'hi')", [chatId])).e, "other signed-in customer cannot send");
const own = (await db.query("select support_start('Mina','0302 7778899','Hi from account') r")).rows[0].r;
check(((await tryq("select * from support_chats")).r?.rows.length ?? 0) === 1, "signed-in customer reads only own chat by user_id");
check(((await db.query("select support_get($1,null,true) r", [own.chat_id])).rows[0].r?.messages?.length) === 1, "owner reads chat without token");
await as("anon");
await as("authenticated", ADMIN);
check((await tryq("update store_settings set chat_enabled = false returning id")).r?.rows.length === 1, "admin can switch chat off");
await as("anon");
check((await tryq("select support_start('Zed Khan','0303 1112223','hello')")).e, "chat off: new chats refused");
await as(null);
await db.query("update store_settings set chat_enabled = true");

// ---------------- 0007: block ----------------
await as("authenticated", ADMIN);
check((await tryq("update support_chats set blocked = true, status = 'closed' where phone_digits = '3015551234' returning id")).r?.rows.length >= 1, "admin can block a phone number");
await as("anon");
check((await tryq("select support_send($1,$2,'after block')", [chatId, tok])).e, "blocked chat cannot send");
check((await tryq("select support_start('Sara','+92 301 5551234','new chat after block')")).e, "blocked number cannot start a new chat");
check((await db.query("select support_get($1,$2,false) r", [chatId, tok])).rows[0].r.blocked === true, "customer window learns the chat is blocked");
await as("authenticated", ADMIN);
check((await tryq("insert into support_messages(chat_id,sender,body) values ($1,'admin','still allowed') returning id", [chatId])).r?.rows.length === 1, "admin can still write in a blocked chat");
check((await tryq("update support_chats set blocked = false where phone_digits = '3015551234' returning id")).r?.rows.length >= 1, "admin can unblock");
await as("anon");
check(!(await tryq("select support_send($1,$2,'back again')", [chatId, tok])).e, "unblocked number can send again");
await as(null);

// ---------------- 0008: AI reply ----------------
await as("authenticated", ADMIN);
check((await tryq("update ai_settings set enabled = true, scope = 'selected', model = 'gemini-test' returning id")).r?.rows.length === 1, "admin can edit AI settings");
check((await tryq("insert into ai_keys(label, api_key) values ('Key 1', 'AIzaSyFAKEKEYFAKEKEYFAKEKEY1234') returning id")).r?.rows.length === 1, "admin can add an API key");
check((await tryq("select api_key from ai_keys")).e, "browser cannot read the secret key column");
check((await tryq("select * from ai_keys")).e, "select * on ai_keys is refused");
const kr = (await tryq("select label, key_hint, status from ai_keys")).r?.rows[0];
check(kr?.key_hint === "1234" && kr?.status === "unknown", "admin sees only the masked hint and status");
check((await tryq("update ai_keys set status = 'ok'")).e, "admin cannot fake the key status");
check((await tryq("update ai_keys set priority = 5, is_active = false returning id")).r?.rows.length === 1, "admin can reorder and switch a key off");
check((await tryq("insert into ai_phone_rules(phone_digits, mode) values ('3015551234', 'on') returning phone_digits")).r?.rows.length === 1, "admin can set a per-customer rule");
check((await tryq("insert into support_messages(chat_id,sender,body) values ($1,'ai','hello') returning id", [chatId])).e, "admin cannot post as the AI");
await as("authenticated", OTHER);
check(((await tryq("select * from ai_settings")).r?.rows.length ?? 0) === 0, "customers cannot read AI settings");
check((await tryq("select label from ai_keys")).e || ((await tryq("select label from ai_keys")).r?.rows.length ?? 0) === 0, "customers cannot read AI keys");
await as("anon");
check((await tryq("select * from ai_phone_rules")).e, "anon cannot read per-customer rules");
await as(null);
await db.query("update ai_keys set api_key = 'AIzaSyNEWKEYNEWKEYNEWKEYNEWK9999', status = 'ok'");
check((await db.query("select status, key_hint from ai_keys")).rows[0].status === "unknown", "replacing a key resets its status");
await db.query("insert into support_messages(chat_id,sender,body) values ($1,'ai','Hello from the assistant')", [chatId]);
await db.query("update support_chats set unread_admin = 0, unread_customer = 0, needs_human = true where id = $1", [chatId]);
await db.query("insert into support_messages(chat_id,sender,body) values ($1,'ai','Another')", [chatId]);
let cr = (await db.query("select unread_customer, unread_admin, last_sender, needs_human from support_chats where id=$1", [chatId])).rows[0];
check(cr.last_sender === "ai" && cr.unread_customer === 1 && cr.unread_admin === 0 && cr.needs_human === true, "AI reply notifies the customer, does not clear needs_human");
await db.query("update ai_settings set pause_hours = 2");
await db.query("insert into support_messages(chat_id,sender,body) values ($1,'admin','Team here')", [chatId]);
cr = (await db.query("select needs_human, ai_paused_until > now() + interval '1 hour 50 minutes' as paused from support_chats where id=$1", [chatId])).rows[0];
check(cr.needs_human === false && cr.paused === true, "human reply clears needs_human and pauses the AI for pause_hours");
await db.query("update ai_settings set pause_hours = 0");
await db.query("insert into support_messages(chat_id,sender,body) values ($1,'admin','Again')", [chatId]);
check((await db.query("select ai_paused_until > now() + interval '300 days' as forever from support_chats where id=$1", [chatId])).rows[0].forever === true, "pause_hours = 0 pauses until re-enabled");
await as("anon");
await db.query("select support_request_human($1,$2)", [chatId, tok]);
await as(null);
cr = (await db.query("select needs_human, ai_paused_until > now() + interval '300 days' as forever from support_chats where id=$1", [chatId])).rows[0];
check(cr.needs_human === true && cr.forever === true, "Talk to a person flags the chat for the team");
check((await db.query("select count(*)::int c from support_messages where chat_id=$1 and sender='ai' and body like 'I have asked our team%'", [chatId])).rows[0].c === 1, "Talk to a person leaves a friendly AI note");
await as("anon");
await db.query("select support_request_human($1,$2)", [chatId, tok]);
check((await tryq("select support_request_human($1, gen_random_uuid())", [chatId])).e, "wrong token cannot request a human");
await as(null);
check((await db.query("select count(*)::int c from support_messages where chat_id=$1 and sender='ai' and body like 'I have asked our team%'", [chatId])).rows[0].c === 1, "asking twice does not repeat the note");
await as("anon");
const gj = (await db.query("select support_get($1,$2,false) r", [chatId, tok])).rows[0].r;
check(gj.needs_human === true && gj.ai_typing === false, "customer window sees needs_human and typing flags");
await as(null);
await db.query("update support_chats set ai_typing_until = now() + interval '30 seconds' where id=$1", [chatId]);
await as("anon");
check((await db.query("select support_get($1,$2,false) r", [chatId, tok])).rows[0].r.ai_typing === true, "typing flag is on while the AI works");
await as(null);
await db.query("update ai_settings set enabled = false, scope = 'everyone', pause_hours = 6");

// The single paste-in file (docs/database/run_0002_to_0008.sql) on a fresh database, run twice.
{
  const db2 = new PGlite();
  await db2.exec(BOOT);
  for (const f of ["0000_orders.sql", "0001_store_settings.sql"]) await db2.exec(readFileSync(MIG + f, "utf8"));
  await db2.exec("insert into orders(customer_name,phone,city,address,subtotal,total,status) values ('Old','0300 1112223','Narowal','Old street 1',1000,1250,'shipped')");
  const ALL = readFileSync(new URL("./run_0002_to_0008.sql", import.meta.url), "utf8");
  try { await db2.exec(ALL); await db2.exec(ALL); check(true, "combined run_0002_to_0008.sql runs twice without errors"); }
  catch (e) { check(false, "combined file: " + e.message); }
  const h = (await db2.query("select status from order_status_history")).rows.map((r) => r.status).sort().join();
  check(h === "pending,shipped", "combined file: backfill is not duplicated by the second run (" + h + ")");
  const fn = (await db2.query("select count(*)::int c from pg_proc where proname in ('track_order','place_order','log_order_status','support_start','support_request_human')")).rows[0].c;
  check(fn === 5, "combined file: functions exist");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
