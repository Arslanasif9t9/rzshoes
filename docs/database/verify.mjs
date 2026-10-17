import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

// Checks migrations 0000-0004 on a real Postgres engine (PGlite) with stand-ins for Supabase auth/roles/products,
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
  create table public.products(id uuid primary key default gen_random_uuid(), sku text unique not null, name text not null, price int not null, sale_price int, is_published boolean not null default true);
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
for (const f of ["0002_store_contact.sql", "0003_customer_accounts.sql", "0004_order_tracking.sql"]) {
  try { await db.exec(readFileSync(MIG + f, "utf8")); check(true, `${f} runs without errors`); }
  catch (e) { check(false, `${f}: ${e.message}`); }
}
for (const f of ["0002_store_contact.sql", "0003_customer_accounts.sql", "0004_order_tracking.sql"]) {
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

// The single paste-in file (docs/database/run_0002_to_0004.sql) on a fresh database, run twice.
{
  const db2 = new PGlite();
  await db2.exec(BOOT);
  for (const f of ["0000_orders.sql", "0001_store_settings.sql"]) await db2.exec(readFileSync(MIG + f, "utf8"));
  await db2.exec("insert into orders(customer_name,phone,city,address,subtotal,total,status) values ('Old','0300 1112223','Narowal','Old street 1',1000,1250,'shipped')");
  const ALL = readFileSync(new URL("./run_0002_to_0004.sql", import.meta.url), "utf8");
  try { await db2.exec(ALL); await db2.exec(ALL); check(true, "combined run_0002_to_0004.sql runs twice without errors"); }
  catch (e) { check(false, "combined file: " + e.message); }
  const h = (await db2.query("select status from order_status_history order by created_at, id")).rows.map((r) => r.status).join();
  check(h === "pending,shipped", "combined file: backfill is not duplicated by the second run (" + h + ")");
  const fn = (await db2.query("select count(*)::int c from pg_proc where proname in ('track_order','place_order','log_order_status')")).rows[0].c;
  check(fn === 3, "combined file: functions exist");
}

console.log(failed ? `\n${failed} FAILED` : "\nALL PASSED");
process.exit(failed ? 1 : 0);
