# Database (Lovable Cloud / Supabase, Postgres)

**Easiest:** run the single file `docs/database/run_0002_to_0004.sql` (migrations 0002+0003+0004 combined, safe to run more than once) in the Lovable SQL editor. Otherwise run migrations **in order**. Tables created in Phase 2 (before `0000`) were created through Lovable itself; their shape is in `src/integrations/supabase/types.ts`.

## Migration log
| File | What it does | Status |
| --- | --- | --- |
| (Phase 2, via Lovable) | `categories`, `products`, `product_images`, `user_roles`, `app_role` enum, `has_role()`, `set_updated_at()`, `product-images` storage bucket, RLS | applied |
| `0000_orders.sql` | `order_status` enum, `order_number_seq` (starts 1001), `orders`, `order_items`, `place_order()` v1 | applied |
| `0001_store_settings.sql` | `store_settings` single row (delivery fee 250, free from 5000), `place_order()` v2 reads it | applied |
| `0002_store_contact.sql` | adds `contact_number`, `contact_email`, `store_address` to `store_settings` | in `run_0002_to_0004.sql`; pending until owner runs it |
| `0003_customer_accounts.sql` | `profiles`, `orders.user_id`, customer read policies, `place_order()` v3 (stores `auth.uid()`) | in `run_0002_to_0004.sql`; pending until owner runs it |
| `0004_order_tracking.sql` | `orders.courier/tracking_number`, `order_status_history` + trigger, `track_order()` | in `run_0002_to_0004.sql`; pending until owner runs it |

After running a file, change its Status here.

**Verification:** migrations 0000-0004 were run end to end on a local Postgres engine (PGlite) with 34 checks (RLS, ordering, tracking, history trigger, backfill, delivery rule). Re-run with `node docs/database/verify.mjs` after changing any migration.

## Tables
- `categories(id, name, slug, sort_order)`; `products(id, sku, slug, name, description, price, sale_price, stock_quantity, sizes, colors, is_published, is_featured, is_new, is_best_seller, category_id, seo_*)`; `product_images(id, product_id, image_url, storage_path, sort_order, alt_text)`.
- `user_roles(user_id, role)` — admin = a row with role `admin`. The only way to be admin.
- `orders(id, order_number 'RZ1001…', customer_name, phone, city, address, notes, status, payment_method 'cod', subtotal, delivery_fee, total, admin_note, courier, tracking_number, user_id NULL for guests, created_at, updated_at)`.
- `order_items(order_id, product_id, sku, name, image_url, size, unit_price, quantity)` — snapshot at order time.
- `order_status_history(order_id, status, created_at)` — written only by trigger `orders_log_status`.
- `store_settings(id=1, delivery_fee, free_delivery_threshold NULL=never free, contact_number digits, contact_email, store_address)` — public read, admin update.
- `profiles(user_id, full_name, phone, city, address)` — customers only, own row only.

## Functions
- `place_order(_customer jsonb, _items jsonb) -> order number` — SECURITY DEFINER; validates input, takes prices from `products` and the delivery rule from `store_settings`, sets `user_id = auth.uid()`. Executable by anon + authenticated.
- `track_order(_number, _phone) -> jsonb | null` — SECURITY DEFINER; needs the order number AND the last 10 digits of the order phone to match; returns limited fields only.
- `has_role(uid, role)`, `set_updated_at()` — helpers.

## Access rules (RLS)
- Public: read published products/images/categories, read `store_settings`, call `place_order` and `track_order`.
- Customer (signed in): read own `orders`, `order_items`, `order_status_history`; read/write own `profiles`.
- Admin: full access to products, orders, items; read history; update `store_settings`.
- Only the `place_order` function inserts orders; only the trigger inserts history.

## Handy checks
```sql
select order_number, status, courier, tracking_number, user_id from orders order by created_at desc limit 5;
select * from store_settings;
select order_id, status, created_at from order_status_history order by created_at desc limit 10;
```
