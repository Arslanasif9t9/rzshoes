# Database (Lovable Cloud / Supabase, Postgres)

**Easiest:** run the single file `docs/database/run_0002_to_0008.sql` (migrations 0002-0008 combined, safe to run more than once) in the Lovable SQL editor. Otherwise run migrations **in order**. Tables created in Phase 2 (before `0000`) were created through Lovable itself; their shape is in `src/integrations/supabase/types.ts`.

## Migration log
| File | What it does | Status |
| --- | --- | --- |
| (Phase 2, via Lovable) | `categories`, `products`, `product_images`, `user_roles`, `app_role` enum, `has_role()`, `set_updated_at()`, `product-images` storage bucket, RLS | applied |
| `0000_orders.sql` | `order_status` enum, `order_number_seq` (starts 1001), `orders`, `order_items`, `place_order()` v1 | applied |
| `0001_store_settings.sql` | `store_settings` single row (delivery fee 250, free from 5000), `place_order()` v2 reads it | applied |
| `0002_store_contact.sql` | adds `contact_number`, `contact_email`, `store_address` to `store_settings` | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0003_customer_accounts.sql` | `profiles`, `orders.user_id`, customer read policies, `place_order()` v3 (stores `auth.uid()`) | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0004_order_tracking.sql` | `orders.courier/tracking_number`, `order_status_history` + trigger, `track_order()` | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0005_growth.sql` | stock control, `order_messages`, `coupons`, `loyalty_tiers`, `marketing_settings`, `referral_codes`, `referrals`, `wishlist`, discount columns on `orders`, `quote_order()`, `place_order()` v4, `claim_order()`, `cancel_order()`, `my_referral_code()`, triggers (restock on cancel, referral reward), `track_order()` v2, announcement + social + delivery-time settings | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0006_support_chat.sql` | `support_chats`, `support_messages`, storage bucket `support`, `support_start()`, `support_send()`, `support_get()`, counter trigger, chat on/off + texts in `store_settings` | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0007_chat_block.sql` | `support_chats.blocked`, triggers that stop a blocked phone from chatting, `support_get()` returns `blocked` | in `run_0002_to_0008.sql`; pending until owner runs it |
| `0008_ai_reply.sql` | `ai_settings`, `ai_keys` (secret column hidden from the browser), `ai_phone_rules`, chat fields `ai_mode/needs_human/ai_replies/ai_typing_until/ai_paused_until`, sender `ai`, `support_request_human()`, updated `support_get()` and counter trigger | in `run_0002_to_0008.sql`; pending until owner runs it |

After running a file, change its Status here.

**Verification:** migrations 0000-0008 were run end to end on a local Postgres engine (PGlite) with 100+ checks (RLS, ordering, tracking, history trigger, backfill, delivery rule). Re-run with `node docs/database/verify.mjs` after changing any migration.

## Tables
- `categories(id, name, slug, sort_order)`; `products(id, sku, slug, name, description, price, sale_price, stock_quantity, sizes, colors, is_published, is_featured, is_new, is_best_seller, category_id, seo_*)`; `product_images(id, product_id, image_url, storage_path, sort_order, alt_text)`.
- `user_roles(user_id, role)` — admin = a row with role `admin`. The only way to be admin.
- `orders(id, order_number 'RZ1001…', customer_name, phone, city, address, notes, status, payment_method 'cod', subtotal, delivery_fee, total, admin_note, courier, tracking_number, user_id NULL for guests, created_at, updated_at)`.
- `order_items(order_id, product_id, sku, name, image_url, size, unit_price, quantity)` — snapshot at order time.
- `order_status_history(order_id, status, created_at)` — written only by trigger `orders_log_status`.
- `store_settings(id=1, delivery_fee, free_delivery_threshold NULL=never free, contact_number digits, contact_email, store_address)` — public read, admin update.
- `profiles(user_id, full_name, phone, city, address)` — customers only, own row only.

## Growth tables (0005)
- `order_messages(order_id, body, created_at)` — admin writes, the customer reads own. Cancelling by the customer also leaves a message for the admin.
- `coupons(code unique ignoring case, kind percent|fixed|free_delivery, value, min_order, max_discount, starts_at, ends_at, usage_limit, per_customer_limit, owner_user_id, is_active, note)` — admin only; customers read only coupons they own (referral rewards). Validated by the database.
- `loyalty_tiers(name, min_orders, reward_kind percent|free_delivery|none, reward_value, color, is_active)` — public read, admin write. Seeded: Silver 3 / Gold 6 / VIP 10 (3 / 5 / 8 %).
- `marketing_settings(id=1, loyalty_enabled, welcome_enabled/amount/min_order, referral_enabled, referral_friend_amount, referral_reward_amount)` — public read, admin update. Welcome and referral start OFF.
- `referral_codes(user_id, code REF......)`, `referrals(order_id, referrer_user_id, status pending|rewarded)`, `wishlist(user_id, sku)`.
- `orders` new columns: `discount`, `discount_label`, `coupon_code`, `stock_taken`, `phone_digits` (generated: last 10 digits, used for matching).
- `store_settings` new columns: `delivery_estimate`, `announcement_enabled/text`, `social_facebook/instagram/tiktok`.

## Support chat tables (0006)
- `support_chats(id, token secret, user_id, customer_name, phone, phone_digits, topic, product_sku/name, order_number, status open|closed, unread_admin, unread_customer, admin_read_at, customer_read_at, last_sender, last_message_at)`; `support_messages(chat_id, sender customer|admin, body <= 2000, image_path)`. A trigger keeps the unread counters and reopens a closed chat on a new message.
- RLS: admin full access (admin messages must have sender = 'admin'); signed-in customers read only their own rows; anon has no table access. Guests use the functions below with the chat token.
- Storage bucket `support`: public read, image types only, 5 MB, upload path must look like `<uuid>/<uuid>.jpg`.
- `store_settings` adds `chat_enabled`, `chat_greeting`, `chat_away_message`, `chat_quick_replies` (one per line).

## AI auto-reply tables (0008)
- `ai_settings` (single row): master `enabled`, `scope` everyone|selected, `timing` always|outside_hours|slow_reply (+hours, minutes), `pause_hours` after a human reply (0 = until resumed), `model`, `extra_instructions`, limits (per chat / minute / day), typing pause, and `down` + `down_reason` (set by the server when every key fails; shown red in admin). Admin only.
- `ai_keys`: label, `api_key` (never selectable by the browser: column privileges), `key_hint` (last 4), priority, is_active, status ok|cooling|invalid|error|unknown, cooldown_until, last_error, uses_today. Admin may insert/delete and update only label/key/priority/is_active; status is written by the server (service role).
- `ai_phone_rules(phone_digits, mode on|off)` per-customer override. `support_chats` also holds `ai_mode` auto|on|off per chat.
- Order of precedence: chat switch, then customer rule, then global rules. Master switch off always wins.
- A human (admin) message clears `needs_human` and pauses the AI for `pause_hours`; "Talk to a person" (`support_request_human`) sets `needs_human` and pauses the AI until a human replies.

## Functions
- `quote_order(_items, _coupon, _phone) -> jsonb` — price preview (subtotal, discount + label, delivery, total, coupon message, stock problems). `_quote()` is the internal engine (not callable by customers).
- `support_start(name, phone, body, topic, product_sku, product_name, order_number, image) -> {chat_id, token}`, `support_send(chat, token, body, image)`, `support_get(chat, token, mark)`: guest chat access by token (or signed-in owner). Limits: 10 messages/minute per chat, 3 open chats per phone per day; refuses when chat is off.
- `support_request_human(chat, token)`: customer asks for a person (flags the chat, leaves a friendly note).
- `claim_order(_number, _phone)` (signed-in only) links a guest order to the account; `cancel_order(_number, _phone)` cancels a pending order; `my_referral_code()` returns/creates the caller's code.
- `place_order(_customer jsonb, _items jsonb, _coupon text default null) -> order number` — SECURITY DEFINER; validates input, takes prices from `products` and the delivery rule from `store_settings`, sets `user_id = auth.uid()`. Also checks stock (and subtracts it), applies the single best discount, limits 5 pending orders per phone per hour. Executable by anon + authenticated.
- `track_order(_number, _phone) -> jsonb | null` — SECURITY DEFINER; needs the order number AND the last 10 digits of the order phone to match; returns limited fields only.
- `has_role(uid, role)`, `set_updated_at()` — helpers.

## Access rules (RLS)
- Public: read published products/images/categories, read `store_settings`, call `place_order` and `track_order`.
- Customer (signed in): read own `orders`, `order_items`, `order_status_history`; read/write own `profiles`.
- Admin: full access to products, orders, items; read history; update `store_settings`.
- Only the `place_order` function inserts orders; only the trigger inserts history.
- Customers can also read their own `order_messages`, `wishlist`, `referrals`, own reward `coupons`; admin manages coupons, tiers, marketing settings and messages.

## Handy checks
```sql
select order_number, status, courier, tracking_number, user_id from orders order by created_at desc limit 5;
select * from store_settings;
select order_id, status, created_at from order_status_history order by created_at desc limit 10;
```
