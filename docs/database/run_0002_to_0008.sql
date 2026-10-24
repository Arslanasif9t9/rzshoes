-- R.Z Shoes: migrations 0002 to 0008 in one file. Paste the WHOLE file into the Lovable SQL editor and run it once (safe to run again).
-- Step A: admin-editable store contact details (used site-wide: header, footer, contact page, WhatsApp links).
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS contact_number text NOT NULL DEFAULT '923700180095' CHECK (contact_number ~ '^[0-9]{10,15}$'),
  ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT 'rzshoes.pk@gmail.com' CHECK (length(contact_email) BETWEEN 5 AND 120),
  ADD COLUMN IF NOT EXISTS store_address text NOT NULL DEFAULT 'R.Z Shoes, Khajoor Wali Gali, Narowal, Punjab, Pakistan' CHECK (length(store_address) BETWEEN 5 AND 250);

-- Step C: customer accounts. Customers sign up with email + password (Supabase Auth); they have no admin role.
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Link orders to the signed-in customer (guest orders keep user_id NULL).
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS orders_user_id_idx ON public.orders(user_id);
DROP POLICY IF EXISTS "Customers read own orders" ON public.orders;
CREATE POLICY "Customers read own orders" ON public.orders FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Customers read own order items" ON public.order_items;
CREATE POLICY "Customers read own order items" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.user_id = (SELECT auth.uid())));

-- place_order now also stores auth.uid() (NULL for guests). Delivery rule still comes from store_settings.
CREATE OR REPLACE FUNCTION public.place_order(_customer jsonb, _items jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _order_id uuid; _number text; _subtotal integer := 0; _fee integer; _item jsonb; _p record; _qty integer;
  _name text := btrim(coalesce(_customer->>'name','')); _phone text := btrim(coalesce(_customer->>'phone',''));
  _city text := btrim(coalesce(_customer->>'city','')); _address text := btrim(coalesce(_customer->>'address',''));
  _s record;
BEGIN
  IF length(_name) < 2 OR length(_name) > 100 THEN RAISE EXCEPTION 'Please enter your name'; END IF;
  IF _phone !~ '^\+?[0-9 \-]{10,15}$' THEN RAISE EXCEPTION 'Please enter a valid phone number'; END IF;
  IF length(_city) < 2 OR length(_city) > 80 THEN RAISE EXCEPTION 'Please enter your city'; END IF;
  IF length(_address) < 5 OR length(_address) > 400 THEN RAISE EXCEPTION 'Please enter your full address'; END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 30 THEN RAISE EXCEPTION 'Your bag is empty'; END IF;

  INSERT INTO orders (customer_name, phone, city, address, notes, subtotal, total, user_id)
  VALUES (_name, _phone, _city, _address, left(coalesce(_customer->>'notes',''), 500), 0, 0, auth.uid())
  RETURNING id, order_number INTO _order_id, _number;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := greatest(1, least(20, coalesce((_item->>'quantity')::integer, 1)));
    SELECT p.id, p.sku, p.name, coalesce(p.sale_price, p.price) AS unit_price,
      (SELECT image_url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_url
    INTO _p FROM products p WHERE p.sku = _item->>'sku' AND p.is_published;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product in your bag is no longer available'; END IF;
    INSERT INTO order_items (order_id, product_id, sku, name, image_url, size, unit_price, quantity)
    VALUES (_order_id, _p.id, _p.sku, _p.name, _p.image_url, left(coalesce(_item->>'size',''), 10), _p.unit_price, _qty);
    _subtotal := _subtotal + _p.unit_price * _qty;
  END LOOP;

  SELECT delivery_fee, free_delivery_threshold INTO _s FROM store_settings WHERE id = 1;
  IF NOT FOUND THEN _s.delivery_fee := 250; _s.free_delivery_threshold := 5000; END IF;
  _fee := CASE WHEN _s.free_delivery_threshold IS NOT NULL AND _subtotal >= _s.free_delivery_threshold THEN 0 ELSE _s.delivery_fee END;
  UPDATE orders SET subtotal = _subtotal, delivery_fee = _fee, total = _subtotal + _fee WHERE id = _order_id;
  RETURN _number;
END $$;
REVOKE ALL ON FUNCTION public.place_order(jsonb, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.place_order(jsonb, jsonb) TO anon, authenticated;

-- Step D: order tracking. Courier details, automatic status history, and a guest tracking function.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier text NOT NULL DEFAULT '' CHECK (length(courier) <= 60),
  ADD COLUMN IF NOT EXISTS tracking_number text NOT NULL DEFAULT '' CHECK (length(tracking_number) <= 60);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status public.order_status NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_status_history_order_idx ON public.order_status_history(order_id, created_at);
GRANT SELECT ON public.order_status_history TO authenticated;
GRANT ALL ON public.order_status_history TO service_role;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read status history" ON public.order_status_history;
CREATE POLICY "Admins read status history" ON public.order_status_history FOR SELECT TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "Customers read own status history" ON public.order_status_history;
CREATE POLICY "Customers read own status history" ON public.order_status_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_status_history.order_id AND o.user_id = (SELECT auth.uid())));

-- History rows are written only by this trigger (on order creation and on every status change).
CREATE OR REPLACE FUNCTION public.log_order_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO order_status_history (order_id, status, created_at) VALUES (NEW.id, NEW.status, NEW.created_at);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO order_status_history (order_id, status) VALUES (NEW.id, NEW.status);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.log_order_status() FROM public;
DROP TRIGGER IF EXISTS orders_log_status ON public.orders;
CREATE TRIGGER orders_log_status AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.log_order_status();

-- Backfill history for orders that already exist.
INSERT INTO public.order_status_history (order_id, status, created_at)
  SELECT o.id, 'pending', o.created_at FROM public.orders o
  WHERE NOT EXISTS (SELECT 1 FROM public.order_status_history h WHERE h.order_id = o.id);
INSERT INTO public.order_status_history (order_id, status, created_at)
  SELECT o.id, o.status, o.updated_at FROM public.orders o
  WHERE o.status <> 'pending' AND NOT EXISTS (SELECT 1 FROM public.order_status_history h WHERE h.order_id = o.id AND h.status = o.status);

-- Guest tracking: needs the order number AND the phone number used on the order (last 10 digits must match).
CREATE OR REPLACE FUNCTION public.track_order(_number text, _phone text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _o orders%ROWTYPE; _d text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10);
BEGIN
  IF length(_d) < 10 THEN RETURN NULL; END IF;
  SELECT * INTO _o FROM orders
    WHERE order_number = upper(btrim(coalesce(_number, ''))) AND right(regexp_replace(phone, '\D', '', 'g'), 10) = _d;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'order_number', _o.order_number, 'status', _o.status, 'created_at', _o.created_at,
    'subtotal', _o.subtotal, 'delivery_fee', _o.delivery_fee, 'total', _o.total,
    'courier', _o.courier, 'tracking_number', _o.tracking_number,
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'size', i.size, 'quantity', i.quantity, 'unit_price', i.unit_price, 'image_url', i.image_url) ORDER BY i.created_at), '[]'::jsonb) FROM order_items i WHERE i.order_id = _o.id),
    'history', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'created_at', h.created_at) ORDER BY h.created_at), '[]'::jsonb) FROM order_status_history h WHERE h.order_id = _o.id)
  );
END $$;
REVOKE ALL ON FUNCTION public.track_order(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.track_order(text, text) TO anon, authenticated;

-- Step E (growth): stock control, customer messages, coupons, loyalty badges, welcome + referral offers,
-- wishlist, claim/cancel order, site announcement + social links. Safe to run more than once.

-- 1. Store settings: delivery time text, announcement bar, social links (all editable by the admin).
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS delivery_estimate text NOT NULL DEFAULT '3-5 working days' CHECK (length(delivery_estimate) <= 80),
  ADD COLUMN IF NOT EXISTS announcement_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS announcement_text text NOT NULL DEFAULT '' CHECK (length(announcement_text) <= 160),
  ADD COLUMN IF NOT EXISTS social_facebook text NOT NULL DEFAULT '' CHECK (length(social_facebook) <= 200),
  ADD COLUMN IF NOT EXISTS social_instagram text NOT NULL DEFAULT '' CHECK (length(social_instagram) <= 200),
  ADD COLUMN IF NOT EXISTS social_tiktok text NOT NULL DEFAULT '' CHECK (length(social_tiktok) <= 200);

-- 2. Orders: discount info, normalised phone (last 10 digits) and a flag saying stock was taken for this order.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0 CHECK (discount >= 0),
  ADD COLUMN IF NOT EXISTS discount_label text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS coupon_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_taken boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS phone_digits text GENERATED ALWAYS AS (right(regexp_replace(phone, '\D', '', 'g'), 10)) STORED;
CREATE INDEX IF NOT EXISTS orders_phone_digits_idx ON public.orders(phone_digits);

-- 3. Messages from the shop to the customer (shown on the track page and in My Orders).
CREATE TABLE IF NOT EXISTS public.order_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 600),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_messages_order_id_idx ON public.order_messages(order_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_messages TO authenticated;
GRANT ALL ON public.order_messages TO service_role;
ALTER TABLE public.order_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage order messages" ON public.order_messages;
CREATE POLICY "Admins manage order messages" ON public.order_messages FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "Customers read own order messages" ON public.order_messages;
CREATE POLICY "Customers read own order messages" ON public.order_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_messages.order_id AND o.user_id = (SELECT auth.uid())));

-- 4. Marketing tables.
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_-]{3,30}$'),
  kind text NOT NULL CHECK (kind IN ('percent', 'fixed', 'free_delivery')),
  value integer NOT NULL DEFAULT 0 CHECK (value >= 0),
  min_order integer NOT NULL DEFAULT 0 CHECK (min_order >= 0),
  max_discount integer CHECK (max_discount IS NULL OR max_discount >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_customer_limit integer NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 1),
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_value_ok CHECK (kind = 'free_delivery' OR value > 0),
  CONSTRAINT coupons_percent_ok CHECK (kind <> 'percent' OR value <= 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS coupons_code_key ON public.coupons (upper(code));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage coupons" ON public.coupons;
CREATE POLICY "Admins manage coupons" ON public.coupons FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "Customers read own reward coupons" ON public.coupons;
CREATE POLICY "Customers read own reward coupons" ON public.coupons FOR SELECT TO authenticated USING (owner_user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.loyalty_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 30),
  min_orders integer NOT NULL CHECK (min_orders > 0),
  reward_kind text NOT NULL DEFAULT 'percent' CHECK (reward_kind IN ('percent', 'free_delivery', 'none')),
  reward_value integer NOT NULL DEFAULT 0 CHECK (reward_value >= 0 AND reward_value <= 100),
  color text NOT NULL DEFAULT '#b08d57' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.loyalty_tiers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.loyalty_tiers TO authenticated;
GRANT ALL ON public.loyalty_tiers TO service_role;
ALTER TABLE public.loyalty_tiers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone reads tiers" ON public.loyalty_tiers;
CREATE POLICY "Anyone reads tiers" ON public.loyalty_tiers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage tiers" ON public.loyalty_tiers;
CREATE POLICY "Admins manage tiers" ON public.loyalty_tiers FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
INSERT INTO public.loyalty_tiers (name, min_orders, reward_kind, reward_value, color)
  SELECT v.name, v.min_orders, 'percent', v.reward_value, v.color
  FROM (VALUES ('Silver', 3, 3, '#9ca3af'), ('Gold', 6, 5, '#d4a017'), ('VIP', 10, 8, '#7c3aed')) AS v(name, min_orders, reward_value, color)
  WHERE NOT EXISTS (SELECT 1 FROM public.loyalty_tiers);

CREATE TABLE IF NOT EXISTS public.marketing_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  loyalty_enabled boolean NOT NULL DEFAULT true,
  welcome_enabled boolean NOT NULL DEFAULT false,
  welcome_amount integer NOT NULL DEFAULT 200 CHECK (welcome_amount >= 0),
  welcome_min_order integer NOT NULL DEFAULT 1000 CHECK (welcome_min_order >= 0),
  referral_enabled boolean NOT NULL DEFAULT false,
  referral_friend_amount integer NOT NULL DEFAULT 200 CHECK (referral_friend_amount >= 0),
  referral_reward_amount integer NOT NULL DEFAULT 200 CHECK (referral_reward_amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.marketing_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
GRANT SELECT ON public.marketing_settings TO anon, authenticated;
GRANT UPDATE ON public.marketing_settings TO authenticated;
GRANT ALL ON public.marketing_settings TO service_role;
ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone reads marketing settings" ON public.marketing_settings;
CREATE POLICY "Anyone reads marketing settings" ON public.marketing_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins update marketing settings" ON public.marketing_settings;
CREATE POLICY "Admins update marketing settings" ON public.marketing_settings FOR UPDATE TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
DROP TRIGGER IF EXISTS marketing_settings_set_updated_at ON public.marketing_settings;
CREATE TRIGGER marketing_settings_set_updated_at BEFORE UPDATE ON public.marketing_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.referral_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referral_codes TO authenticated;
GRANT ALL ON public.referral_codes TO service_role;
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own referral code" ON public.referral_codes;
CREATE POLICY "Users read own referral code" ON public.referral_codes FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rewarded')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read referrals" ON public.referrals;
CREATE POLICY "Admins read referrals" ON public.referrals FOR SELECT TO authenticated USING (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "Referrers read own referrals" ON public.referrals;
CREATE POLICY "Referrers read own referrals" ON public.referrals FOR SELECT TO authenticated USING (referrer_user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.wishlist (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sku text NOT NULL CHECK (length(sku) BETWEEN 1 AND 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, sku)
);
GRANT SELECT, INSERT, DELETE ON public.wishlist TO authenticated;
GRANT ALL ON public.wishlist TO service_role;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own wishlist" ON public.wishlist;
CREATE POLICY "Users read own wishlist" ON public.wishlist FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users add to own wishlist" ON public.wishlist;
CREATE POLICY "Users add to own wishlist" ON public.wishlist FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Users remove from own wishlist" ON public.wishlist;
CREATE POLICY "Users remove from own wishlist" ON public.wishlist FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- 5. A customer's own referral code (created on first use).
CREATE OR REPLACE FUNCTION public.my_referral_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _u uuid := auth.uid(); _c text;
BEGIN
  IF _u IS NULL THEN RETURN NULL; END IF;
  SELECT code INTO _c FROM referral_codes WHERE user_id = _u;
  IF _c IS NOT NULL THEN RETURN _c; END IF;
  LOOP
    _c := 'REF' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    BEGIN
      INSERT INTO referral_codes (user_id, code) VALUES (_u, _c);
      RETURN _c;
    EXCEPTION WHEN unique_violation THEN
      SELECT code INTO _c FROM referral_codes WHERE user_id = _u;
      IF _c IS NOT NULL THEN RETURN _c; END IF;
    END;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.my_referral_code() FROM public;
GRANT EXECUTE ON FUNCTION public.my_referral_code() TO authenticated;

-- 6. The price engine. Prices, stock, delivery and the single best discount are all worked out here, never in the browser.
CREATE OR REPLACE FUNCTION public._quote(_items jsonb, _coupon text, _phone text, _uid uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _item jsonb; _p record; _qty integer; _subtotal integer := 0; _fee integer; _s record; _m record; _c record; _t record; _r record;
  _digits text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10);
  _code text := upper(btrim(coalesce(_coupon, '')));
  _problems jsonb := '[]'::jsonb;
  _best integer := 0; _best_label text := ''; _best_kind text := ''; _best_code text := ''; _best_ship boolean := false; _best_ref uuid := NULL;
  _cand integer; _val integer; _cmsg text := ''; _cok boolean := true;
  _first boolean; _delivered integer; _used integer;
BEGIN
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 30 THEN RAISE EXCEPTION 'Your bag is empty'; END IF;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := greatest(1, least(20, coalesce((_item->>'quantity')::integer, 1)));
    SELECT coalesce(p.sale_price, p.price) AS unit_price INTO _p FROM products p WHERE p.sku = _item->>'sku' AND p.is_published;
    IF NOT FOUND THEN
      _problems := _problems || jsonb_build_array(jsonb_build_object('sku', _item->>'sku', 'name', coalesce(_item->>'sku', 'A product'), 'available', 0, 'reason', 'missing'));
    ELSE
      _subtotal := _subtotal + _p.unit_price * _qty;
    END IF;
  END LOOP;

  FOR _p IN
    SELECT p.sku, p.name, p.stock_quantity AS stock, sum(greatest(1, least(20, coalesce((e->>'quantity')::integer, 1))))::integer AS qty
    FROM jsonb_array_elements(_items) e JOIN products p ON p.sku = e->>'sku' AND p.is_published
    GROUP BY p.sku, p.name, p.stock_quantity
  LOOP
    IF _p.qty > _p.stock THEN
      _problems := _problems || jsonb_build_array(jsonb_build_object('sku', _p.sku, 'name', _p.name, 'available', greatest(_p.stock, 0), 'reason', 'stock'));
    END IF;
  END LOOP;

  SELECT delivery_fee, free_delivery_threshold INTO _s FROM store_settings WHERE id = 1;
  IF NOT FOUND THEN _s.delivery_fee := 250; _s.free_delivery_threshold := 5000; END IF;
  _fee := CASE WHEN _s.free_delivery_threshold IS NOT NULL AND _subtotal >= _s.free_delivery_threshold THEN 0 ELSE _s.delivery_fee END;

  SELECT * INTO _m FROM marketing_settings WHERE id = 1;
  IF NOT FOUND THEN _m.loyalty_enabled := false; _m.welcome_enabled := false; _m.referral_enabled := false; END IF;

  _first := NOT EXISTS (
    SELECT 1 FROM orders o WHERE o.status <> 'cancelled'
      AND ((length(_digits) = 10 AND o.phone_digits = _digits) OR (_uid IS NOT NULL AND o.user_id = _uid)));

  -- Candidate 1: the code the customer typed (coupon first, then a friend's referral code).
  IF _code <> '' THEN
    SELECT * INTO _c FROM coupons WHERE upper(code) = _code;
    IF FOUND THEN
      IF NOT _c.is_active OR (_c.owner_user_id IS NOT NULL AND _c.owner_user_id IS DISTINCT FROM _uid) THEN
        _cok := false; _cmsg := 'This code is not valid';
      ELSIF (_c.starts_at IS NOT NULL AND _c.starts_at > now()) OR (_c.ends_at IS NOT NULL AND _c.ends_at < now()) THEN
        _cok := false; _cmsg := 'This code has expired or is not active yet';
      ELSIF _subtotal < _c.min_order THEN
        _cok := false; _cmsg := 'Spend Rs. ' || _c.min_order || ' or more to use this code';
      ELSE
        SELECT count(*) INTO _used FROM orders o WHERE upper(o.coupon_code) = _code AND o.status <> 'cancelled';
        IF _c.usage_limit IS NOT NULL AND _used >= _c.usage_limit THEN
          _cok := false; _cmsg := 'This code has been fully used';
        ELSE
          SELECT count(*) INTO _used FROM orders o WHERE upper(o.coupon_code) = _code AND o.status <> 'cancelled'
            AND ((length(_digits) = 10 AND o.phone_digits = _digits) OR (_uid IS NOT NULL AND o.user_id = _uid));
          IF _used >= _c.per_customer_limit THEN
            _cok := false; _cmsg := 'You have already used this code';
          ELSE
            IF _c.kind = 'percent' THEN _cand := floor(_subtotal * _c.value / 100.0)::integer; IF _c.max_discount IS NOT NULL THEN _cand := least(_cand, _c.max_discount); END IF;
            ELSIF _c.kind = 'fixed' THEN _cand := least(_c.value, _subtotal);
            ELSE _cand := 0; END IF;
            _cand := least(_cand, _subtotal);
            _val := _cand + CASE WHEN _c.kind = 'free_delivery' THEN _fee ELSE 0 END;
            IF _val > 0 THEN
              _best := _val; _best_kind := 'coupon'; _best_code := _c.code; _best_ship := (_c.kind = 'free_delivery');
              _best_label := CASE _c.kind WHEN 'percent' THEN _c.value || '% off (' || upper(_c.code) || ')' WHEN 'fixed' THEN 'Rs. ' || _cand || ' off (' || upper(_c.code) || ')' ELSE 'Free delivery (' || upper(_c.code) || ')' END;
              _cmsg := 'Code applied';
            ELSE
              _cmsg := CASE WHEN _c.kind = 'free_delivery' THEN 'Delivery is already free on this order' ELSE 'This code gives no discount on this order' END;
            END IF;
          END IF;
        END IF;
      END IF;
    ELSE
      SELECT rc.user_id INTO _r FROM referral_codes rc WHERE upper(rc.code) = _code;
      IF FOUND AND _m.referral_enabled THEN
        IF _r.user_id IS NOT DISTINCT FROM _uid THEN _cok := false; _cmsg := 'You cannot use your own code';
        ELSIF EXISTS (SELECT 1 FROM profiles pr WHERE pr.user_id = _r.user_id AND length(_digits) = 10 AND right(regexp_replace(pr.phone, '\D', '', 'g'), 10) = _digits) THEN
          _cok := false; _cmsg := 'You cannot use your own code';
        ELSIF NOT _first THEN _cok := false; _cmsg := 'Friend codes work on your first order only';
        ELSE
          _cand := least(_m.referral_friend_amount, _subtotal);
          IF _cand > _best THEN _best := _cand; _best_kind := 'referral'; _best_code := _code; _best_label := 'Friend offer (' || _code || ')'; _best_ship := false; _best_ref := _r.user_id; _cmsg := 'Code applied';
          ELSE _cmsg := 'Code is valid, but a better offer is already applied'; END IF;
        END IF;
      ELSE
        _cok := false; _cmsg := 'This code is not valid';
      END IF;
    END IF;
  END IF;

  -- Candidate 2: welcome offer (first order).
  IF _m.welcome_enabled AND _first AND _subtotal >= _m.welcome_min_order THEN
    _cand := least(_m.welcome_amount, _subtotal);
    IF _cand > _best THEN
      _best := _cand; _best_kind := 'welcome'; _best_code := ''; _best_label := 'Welcome offer'; _best_ship := false; _best_ref := NULL;
      IF _code <> '' AND _cok THEN _cmsg := 'Code is valid, but a better offer is already applied'; END IF;
    END IF;
  END IF;

  -- Candidate 3: loyalty tier (signed-in customers, counts delivered orders only).
  IF _m.loyalty_enabled AND _uid IS NOT NULL THEN
    SELECT count(*) INTO _delivered FROM orders o WHERE o.user_id = _uid AND o.status = 'delivered';
    SELECT * INTO _t FROM loyalty_tiers WHERE is_active AND min_orders <= _delivered AND reward_kind <> 'none' ORDER BY min_orders DESC LIMIT 1;
    IF FOUND THEN
      IF _t.reward_kind = 'percent' THEN _cand := floor(_subtotal * _t.reward_value / 100.0)::integer; _val := _cand;
      ELSE _cand := 0; _val := _fee; END IF;
      IF _val > _best THEN
        _best := _val; _best_kind := 'tier'; _best_code := ''; _best_ship := (_t.reward_kind = 'free_delivery'); _best_ref := NULL;
        _best_label := _t.name || ' member ' || CASE WHEN _t.reward_kind = 'percent' THEN _t.reward_value || '% off' ELSE 'free delivery' END;
        IF _code <> '' AND _cok THEN _cmsg := 'Code is valid, but a better offer is already applied'; END IF;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'subtotal', _subtotal,
    'discount', CASE WHEN _best_ship THEN 0 ELSE _best END,
    'delivery_fee', CASE WHEN _best_ship THEN 0 ELSE _fee END,
    'total', _subtotal - CASE WHEN _best_ship THEN 0 ELSE _best END + CASE WHEN _best_ship THEN 0 ELSE _fee END,
    'discount_label', _best_label,
    'applied', _best_kind,
    'applied_code', CASE WHEN _best_kind IN ('coupon', 'referral') THEN _best_code ELSE '' END,
    'referral_owner', _best_ref,
    'coupon_ok', _cok,
    'coupon_message', _cmsg,
    'problems', _problems
  );
END $$;
REVOKE ALL ON FUNCTION public._quote(jsonb, text, text, uuid) FROM public;

CREATE OR REPLACE FUNCTION public.quote_order(_items jsonb, _coupon text DEFAULT NULL, _phone text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public._quote(_items, _coupon, _phone, auth.uid()) $$;
REVOKE ALL ON FUNCTION public.quote_order(jsonb, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.quote_order(jsonb, text, text) TO anon, authenticated;

-- 7. place_order v4: stock check + stock taken, one best discount, simple spam limit, referral record.
DROP FUNCTION IF EXISTS public.place_order(jsonb, jsonb);
CREATE OR REPLACE FUNCTION public.place_order(_customer jsonb, _items jsonb, _coupon text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _order_id uuid; _number text; _item jsonb; _p record; _qty integer; _q jsonb; _prob jsonb;
  _name text := btrim(coalesce(_customer->>'name','')); _phone text := btrim(coalesce(_customer->>'phone',''));
  _city text := btrim(coalesce(_customer->>'city','')); _address text := btrim(coalesce(_customer->>'address',''));
  _digits text;
BEGIN
  IF length(_name) < 2 OR length(_name) > 100 THEN RAISE EXCEPTION 'Please enter your name'; END IF;
  IF _phone !~ '^\+?[0-9 \-]{10,15}$' THEN RAISE EXCEPTION 'Please enter a valid phone number'; END IF;
  IF length(_city) < 2 OR length(_city) > 80 THEN RAISE EXCEPTION 'Please enter your city'; END IF;
  IF length(_address) < 5 OR length(_address) > 400 THEN RAISE EXCEPTION 'Please enter your full address'; END IF;
  IF jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 30 THEN RAISE EXCEPTION 'Your bag is empty'; END IF;
  _digits := right(regexp_replace(_phone, '\D', '', 'g'), 10);
  IF (SELECT count(*) FROM orders o WHERE o.phone_digits = _digits AND o.status = 'pending' AND o.created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'Too many orders from this number. Please call us to place more orders.';
  END IF;

  _q := public._quote(_items, _coupon, _phone, auth.uid());
  IF jsonb_array_length(_q->'problems') > 0 THEN
    _prob := _q->'problems'->0;
    IF _prob->>'reason' = 'missing' THEN RAISE EXCEPTION 'A product in your bag is no longer available'; END IF;
    IF (_prob->>'available')::integer = 0 THEN RAISE EXCEPTION '% is sold out', _prob->>'name'; END IF;
    RAISE EXCEPTION 'Only % left of %', _prob->>'available', _prob->>'name';
  END IF;
  IF btrim(coalesce(_coupon, '')) <> '' AND NOT (_q->>'coupon_ok')::boolean THEN RAISE EXCEPTION '%', _q->>'coupon_message'; END IF;

  INSERT INTO orders (customer_name, phone, city, address, notes, subtotal, delivery_fee, discount, discount_label, coupon_code, total, user_id, stock_taken)
  VALUES (_name, _phone, _city, _address, left(coalesce(_customer->>'notes',''), 500),
          (_q->>'subtotal')::integer, (_q->>'delivery_fee')::integer, (_q->>'discount')::integer, _q->>'discount_label', _q->>'applied_code', (_q->>'total')::integer, auth.uid(), true)
  RETURNING id, order_number INTO _order_id, _number;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := greatest(1, least(20, coalesce((_item->>'quantity')::integer, 1)));
    SELECT p.id, p.sku, p.name, coalesce(p.sale_price, p.price) AS unit_price,
      (SELECT image_url FROM product_images i WHERE i.product_id = p.id ORDER BY sort_order LIMIT 1) AS image_url
    INTO _p FROM products p WHERE p.sku = _item->>'sku' AND p.is_published;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product in your bag is no longer available'; END IF;
    UPDATE products SET stock_quantity = stock_quantity - _qty WHERE id = _p.id AND stock_quantity >= _qty;
    IF NOT FOUND THEN RAISE EXCEPTION 'Sorry, % just sold out. Please update your bag.', _p.name; END IF;
    INSERT INTO order_items (order_id, product_id, sku, name, image_url, size, unit_price, quantity)
    VALUES (_order_id, _p.id, _p.sku, _p.name, _p.image_url, left(coalesce(_item->>'size',''), 10), _p.unit_price, _qty);
  END LOOP;

  IF _q->>'applied' = 'referral' THEN
    INSERT INTO referrals (order_id, referrer_user_id, code) VALUES (_order_id, (_q->>'referral_owner')::uuid, _q->>'applied_code');
  END IF;
  RETURN _number;
END $$;
REVOKE ALL ON FUNCTION public.place_order(jsonb, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION public.place_order(jsonb, jsonb, text) TO anon, authenticated;

-- 8. Stock goes back when an order is cancelled (and is taken again if a cancelled order is re-opened).
CREATE OR REPLACE FUNCTION public.orders_restock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.stock_taken AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'cancelled' THEN
      UPDATE products p SET stock_quantity = p.stock_quantity + s.q
      FROM (SELECT product_id, sum(quantity)::integer AS q FROM order_items WHERE order_id = NEW.id AND product_id IS NOT NULL GROUP BY product_id) s
      WHERE p.id = s.product_id;
    ELSIF OLD.status = 'cancelled' THEN
      UPDATE products p SET stock_quantity = greatest(0, p.stock_quantity - s.q)
      FROM (SELECT product_id, sum(quantity)::integer AS q FROM order_items WHERE order_id = NEW.id AND product_id IS NOT NULL GROUP BY product_id) s
      WHERE p.id = s.product_id;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.orders_restock() FROM public;
DROP TRIGGER IF EXISTS orders_restock_trg ON public.orders;
CREATE TRIGGER orders_restock_trg AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_restock();

-- 9. When a referred friend's order is delivered, the referrer gets a one-time reward coupon.
CREATE OR REPLACE FUNCTION public.referral_reward() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r record; _amt integer;
BEGIN
  IF NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered' THEN
    SELECT referral_reward_amount INTO _amt FROM marketing_settings WHERE id = 1;
    FOR _r IN SELECT * FROM referrals WHERE order_id = NEW.id AND status = 'pending' LOOP
      IF coalesce(_amt, 0) > 0 THEN
        INSERT INTO coupons (code, kind, value, min_order, per_customer_limit, usage_limit, owner_user_id, note)
        VALUES ('RWD' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7)), 'fixed', _amt, 0, 1, 1, _r.referrer_user_id, 'Referral reward')
        ON CONFLICT DO NOTHING;
      END IF;
      UPDATE referrals SET status = 'rewarded' WHERE id = _r.id;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.referral_reward() FROM public;
DROP TRIGGER IF EXISTS orders_referral_reward_trg ON public.orders;
CREATE TRIGGER orders_referral_reward_trg AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.referral_reward();

-- 10. Link an older guest order to the signed-in account (needs order number AND phone, like tracking).
CREATE OR REPLACE FUNCTION public.claim_order(_number text, _phone text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _u uuid := auth.uid(); _d text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10); _id uuid; _owner uuid;
BEGIN
  IF _u IS NULL OR length(_d) < 10 THEN RETURN false; END IF;
  SELECT id, user_id INTO _id, _owner FROM orders WHERE order_number = upper(btrim(coalesce(_number, ''))) AND phone_digits = _d;
  IF _id IS NULL THEN RETURN false; END IF;
  IF _owner = _u THEN RETURN true; END IF;
  IF _owner IS NOT NULL THEN RETURN false; END IF;
  UPDATE orders SET user_id = _u WHERE id = _id AND user_id IS NULL;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_order(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_order(text, text) TO authenticated;

-- 11. A customer can cancel their own order while it is still pending (account owner, or order number + phone).
CREATE OR REPLACE FUNCTION public.cancel_order(_number text, _phone text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _u uuid := auth.uid(); _d text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10); _o orders%ROWTYPE;
BEGIN
  SELECT * INTO _o FROM orders WHERE order_number = upper(btrim(coalesce(_number, '')))
    AND ((_u IS NOT NULL AND user_id = _u) OR (length(_d) = 10 AND phone_digits = _d));
  IF NOT FOUND THEN RETURN false; END IF;
  IF _o.status <> 'pending' THEN RAISE EXCEPTION 'This order can no longer be cancelled online. Please contact us.'; END IF;
  UPDATE orders SET status = 'cancelled' WHERE id = _o.id;
  INSERT INTO order_messages (order_id, body) VALUES (_o.id, 'Order cancelled by the customer.');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.cancel_order(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.cancel_order(text, text) TO anon, authenticated;

-- 12. Tracking now also returns the discount and the shop's messages.
CREATE OR REPLACE FUNCTION public.track_order(_number text, _phone text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _o orders%ROWTYPE; _d text := right(regexp_replace(coalesce(_phone, ''), '\D', '', 'g'), 10);
BEGIN
  IF length(_d) < 10 THEN RETURN NULL; END IF;
  SELECT * INTO _o FROM orders WHERE order_number = upper(btrim(coalesce(_number, ''))) AND phone_digits = _d;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'order_number', _o.order_number, 'status', _o.status, 'created_at', _o.created_at,
    'subtotal', _o.subtotal, 'delivery_fee', _o.delivery_fee, 'discount', _o.discount, 'discount_label', _o.discount_label, 'total', _o.total,
    'courier', _o.courier, 'tracking_number', _o.tracking_number,
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'size', i.size, 'quantity', i.quantity, 'unit_price', i.unit_price, 'image_url', i.image_url) ORDER BY i.created_at), '[]'::jsonb) FROM order_items i WHERE i.order_id = _o.id),
    'history', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'created_at', h.created_at) ORDER BY h.created_at), '[]'::jsonb) FROM order_status_history h WHERE h.order_id = _o.id),
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('body', m.body, 'created_at', m.created_at) ORDER BY m.created_at), '[]'::jsonb) FROM order_messages m WHERE m.order_id = _o.id)
  );
END $$;
REVOKE ALL ON FUNCTION public.track_order(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.track_order(text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Step F: support chat (customer <-> R.Z Shoes team). Idempotent: safe to run more than once.
-- Guests have no login, so every guest action goes through SECURITY DEFINER functions that check a secret chat token.
-- Signed-in customers can also reach their own chats by user_id.

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS chat_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS chat_greeting text NOT NULL DEFAULT 'Assalam o Alaikum! How can we help you today?',
  ADD COLUMN IF NOT EXISTS chat_away_message text NOT NULL DEFAULT 'Thank you for your message. We usually reply within a few hours (10 AM to 9 PM).',
  ADD COLUMN IF NOT EXISTS chat_quick_replies text NOT NULL DEFAULT E'Thank you for contacting R.Z Shoes.\nWe will check and update you shortly.\nYour order has been confirmed and will be shipped soon.\nPlease send a photo of the product so we can help you.\nSorry for the trouble. We will fix this for you.';

CREATE TABLE IF NOT EXISTS public.support_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  phone text NOT NULL,
  phone_digits text GENERATED ALWAYS AS (right(regexp_replace(phone, '\D', '', 'g'), 10)) STORED,
  topic text NOT NULL DEFAULT '',
  product_sku text NOT NULL DEFAULT '',
  product_name text NOT NULL DEFAULT '',
  order_number text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  unread_admin integer NOT NULL DEFAULT 0,
  unread_customer integer NOT NULL DEFAULT 0,
  admin_read_at timestamptz,
  customer_read_at timestamptz,
  last_sender text NOT NULL DEFAULT 'customer',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_chats_last_idx ON public.support_chats(last_message_at DESC);
CREATE INDEX IF NOT EXISTS support_chats_user_idx ON public.support_chats(user_id);
CREATE INDEX IF NOT EXISTS support_chats_phone_idx ON public.support_chats(phone_digits);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.support_chats(id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('customer', 'admin')),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  image_path text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (btrim(body) <> '' OR image_path <> '')
);
CREATE INDEX IF NOT EXISTS support_messages_chat_idx ON public.support_messages(chat_id, created_at);

REVOKE ALL ON public.support_chats, public.support_messages FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.support_chats, public.support_messages TO authenticated;
GRANT ALL ON public.support_chats, public.support_messages TO service_role;
ALTER TABLE public.support_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage chats" ON public.support_chats;
CREATE POLICY "Admins manage chats" ON public.support_chats FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
DROP POLICY IF EXISTS "Customers read own chats" ON public.support_chats;
CREATE POLICY "Customers read own chats" ON public.support_chats FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Admins manage chat messages" ON public.support_messages;
CREATE POLICY "Admins manage chat messages" ON public.support_messages FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin') AND sender = 'admin');
DROP POLICY IF EXISTS "Customers read own chat messages" ON public.support_messages;
CREATE POLICY "Customers read own chat messages" ON public.support_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.support_chats c WHERE c.id = support_messages.chat_id AND c.user_id = (SELECT auth.uid())));

-- Keeps counters in step for every new message (customer functions and admin inserts alike).
CREATE OR REPLACE FUNCTION public.support_after_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.sender = 'customer' THEN
    UPDATE support_chats SET unread_admin = unread_admin + 1, last_sender = 'customer', last_message_at = NEW.created_at, status = 'open' WHERE id = NEW.chat_id;
  ELSE
    UPDATE support_chats SET unread_customer = unread_customer + 1, last_sender = 'admin', last_message_at = NEW.created_at, status = 'open' WHERE id = NEW.chat_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.support_after_message() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS support_messages_after_insert ON public.support_messages;
CREATE TRIGGER support_messages_after_insert AFTER INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.support_after_message();

-- Start a chat. Returns the chat id and the secret token the browser keeps.
CREATE OR REPLACE FUNCTION public.support_start(_name text, _phone text, _body text, _topic text DEFAULT '', _product_sku text DEFAULT '', _product_name text DEFAULT '', _order_number text DEFAULT '', _image text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _id uuid; _tok uuid; _n text := btrim(coalesce(_name, '')); _p text := btrim(coalesce(_phone, ''));
  _b text := btrim(coalesce(_body, '')); _digits text; _img text := coalesce(_image, '');
BEGIN
  IF NOT coalesce((SELECT chat_enabled FROM store_settings WHERE id = 1), true) THEN RAISE EXCEPTION 'Chat is not available right now.'; END IF;
  IF char_length(_n) < 2 OR char_length(_n) > 80 THEN RAISE EXCEPTION 'Please enter your name.'; END IF;
  _digits := right(regexp_replace(_p, '\D', '', 'g'), 10);
  IF char_length(_digits) < 10 THEN RAISE EXCEPTION 'Please enter a valid phone number.'; END IF;
  IF (_b = '' AND _img = '') OR char_length(_b) > 2000 THEN RAISE EXCEPTION 'Please write your message.'; END IF;
  IF _img <> '' AND _img !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' THEN RAISE EXCEPTION 'Invalid image.'; END IF;
  IF (SELECT count(*) FROM support_chats WHERE phone_digits = _digits AND status = 'open' AND created_at > now() - interval '1 day') >= 3 THEN
    RAISE EXCEPTION 'You already have open chats. Please continue in one of them.';
  END IF;
  INSERT INTO support_chats (user_id, customer_name, phone, topic, product_sku, product_name, order_number)
  VALUES ((SELECT auth.uid()), left(_n, 80), left(_p, 30), left(coalesce(_topic, ''), 60), left(coalesce(_product_sku, ''), 40), left(coalesce(_product_name, ''), 120), left(coalesce(_order_number, ''), 30))
  RETURNING id, token INTO _id, _tok;
  INSERT INTO support_messages (chat_id, sender, body, image_path) VALUES (_id, 'customer', _b, _img);
  RETURN jsonb_build_object('chat_id', _id, 'token', _tok);
END $$;

-- Customer sends a message in an existing chat (token, or the signed-in owner).
CREATE OR REPLACE FUNCTION public.support_send(_chat uuid, _token uuid, _body text, _image text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c support_chats; _b text := btrim(coalesce(_body, '')); _img text := coalesce(_image, '');
BEGIN
  SELECT * INTO _c FROM support_chats WHERE id = _chat AND (token = _token OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid())));
  IF NOT FOUND THEN RAISE EXCEPTION 'Chat not found.'; END IF;
  IF (_b = '' AND _img = '') OR char_length(_b) > 2000 THEN RAISE EXCEPTION 'Please write your message.'; END IF;
  IF _img <> '' AND _img !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' THEN RAISE EXCEPTION 'Invalid image.'; END IF;
  IF (SELECT count(*) FROM support_messages WHERE chat_id = _chat AND sender = 'customer' AND created_at > now() - interval '1 minute') >= 10 THEN
    RAISE EXCEPTION 'You are sending messages too fast. Please wait a moment.';
  END IF;
  INSERT INTO support_messages (chat_id, sender, body, image_path) VALUES (_chat, 'customer', _b, _img);
END $$;

-- Read a chat. _mark = true when the customer has the window open (marks the team's messages as seen).
CREATE OR REPLACE FUNCTION public.support_get(_chat uuid, _token uuid, _mark boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c support_chats;
BEGIN
  SELECT * INTO _c FROM support_chats WHERE id = _chat AND (token = _token OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid())));
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF _mark AND _c.unread_customer > 0 THEN
    UPDATE support_chats SET unread_customer = 0, customer_read_at = now() WHERE id = _chat;
    _c.unread_customer := 0;
  END IF;
  RETURN jsonb_build_object(
    'id', _c.id, 'status', _c.status, 'unread', _c.unread_customer, 'admin_read_at', _c.admin_read_at,
    'topic', _c.topic, 'product_name', _c.product_name, 'order_number', _c.order_number, 'customer_name', _c.customer_name,
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'image_path', m.image_path, 'created_at', m.created_at) ORDER BY m.created_at), '[]'::jsonb)
                 FROM (SELECT * FROM support_messages WHERE chat_id = _chat ORDER BY created_at DESC LIMIT 200) m));
END $$;

REVOKE ALL ON FUNCTION public.support_start(text, text, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_send(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.support_get(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_start(text, text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_send(uuid, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.support_get(uuid, uuid, boolean) TO anon, authenticated;

-- Photos: a public bucket with hard-to-guess paths, images only, 5 MB. Skipped automatically where storage does not exist.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('support', 'support', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
    EXECUTE 'DROP POLICY IF EXISTS "Support photos upload" ON storage.objects';
    EXECUTE $p$CREATE POLICY "Support photos upload" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'support' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$')$p$;
    EXECUTE 'DROP POLICY IF EXISTS "Support photos read" ON storage.objects';
    EXECUTE $p$CREATE POLICY "Support photos read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'support')$p$;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- Step G: admin can block a customer's phone number in support chat. Idempotent.
ALTER TABLE public.support_chats ADD COLUMN IF NOT EXISTS blocked boolean NOT NULL DEFAULT false;

-- A blocked number cannot open new chats or send more messages (checked by the database, not the browser).
CREATE OR REPLACE FUNCTION public.support_block_chat() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM support_chats WHERE blocked AND phone_digits = right(regexp_replace(NEW.phone, '\D', '', 'g'), 10)) THEN
    RAISE EXCEPTION 'Chat is not available for this number.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.support_block_chat() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS support_chats_block_check ON public.support_chats;
CREATE TRIGGER support_chats_block_check BEFORE INSERT ON public.support_chats FOR EACH ROW EXECUTE FUNCTION public.support_block_chat();

CREATE OR REPLACE FUNCTION public.support_block_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.sender = 'customer' AND EXISTS (SELECT 1 FROM support_chats WHERE id = NEW.chat_id AND blocked) THEN
    RAISE EXCEPTION 'You can no longer send messages in this chat.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.support_block_message() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS support_messages_block_check ON public.support_messages;
CREATE TRIGGER support_messages_block_check BEFORE INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.support_block_message();

-- support_get now also tells the customer's window when the chat is blocked.
CREATE OR REPLACE FUNCTION public.support_get(_chat uuid, _token uuid, _mark boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c support_chats;
BEGIN
  SELECT * INTO _c FROM support_chats WHERE id = _chat AND (token = _token OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid())));
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF _mark AND _c.unread_customer > 0 THEN
    UPDATE support_chats SET unread_customer = 0, customer_read_at = now() WHERE id = _chat;
    _c.unread_customer := 0;
  END IF;
  RETURN jsonb_build_object(
    'id', _c.id, 'status', _c.status, 'blocked', _c.blocked, 'unread', _c.unread_customer, 'admin_read_at', _c.admin_read_at,
    'topic', _c.topic, 'product_name', _c.product_name, 'order_number', _c.order_number, 'customer_name', _c.customer_name,
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'image_path', m.image_path, 'created_at', m.created_at) ORDER BY m.created_at), '[]'::jsonb)
                 FROM (SELECT * FROM support_messages WHERE chat_id = _chat ORDER BY created_at DESC LIMIT 200) m));
END $$;
REVOKE ALL ON FUNCTION public.support_get(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_get(uuid, uuid, boolean) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Step H: AI auto-reply for support chat (Gemini, called from the app's server). Idempotent: safe to run more than once.
-- API keys are stored here but the browser can never read them back (column privileges); only the server (service role) reads them.

CREATE TABLE IF NOT EXISTS public.ai_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  scope text NOT NULL DEFAULT 'everyone' CHECK (scope IN ('everyone', 'selected')),
  timing text NOT NULL DEFAULT 'always' CHECK (timing IN ('always', 'outside_hours', 'slow_reply')),
  hours_start text NOT NULL DEFAULT '10:00',
  hours_end text NOT NULL DEFAULT '21:00',
  slow_minutes integer NOT NULL DEFAULT 10 CHECK (slow_minutes BETWEEN 1 AND 240),
  pause_hours integer NOT NULL DEFAULT 6 CHECK (pause_hours BETWEEN 0 AND 168),
  model text NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  extra_instructions text NOT NULL DEFAULT '' CHECK (char_length(extra_instructions) <= 3000),
  max_replies_per_chat integer NOT NULL DEFAULT 8 CHECK (max_replies_per_chat BETWEEN 1 AND 50),
  max_per_minute integer NOT NULL DEFAULT 20 CHECK (max_per_minute BETWEEN 1 AND 200),
  daily_cap integer NOT NULL DEFAULT 500 CHECK (daily_cap BETWEEN 10 AND 10000),
  min_delay_seconds integer NOT NULL DEFAULT 2 CHECK (min_delay_seconds BETWEEN 0 AND 10),
  down boolean NOT NULL DEFAULT false,
  down_reason text NOT NULL DEFAULT '',
  down_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.ai_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
REVOKE ALL ON public.ai_settings FROM anon;
GRANT SELECT, UPDATE ON public.ai_settings TO authenticated;
GRANT ALL ON public.ai_settings TO service_role;
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage ai settings" ON public.ai_settings;
CREATE POLICY "Admins manage ai settings" ON public.ai_settings FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

CREATE TABLE IF NOT EXISTS public.ai_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  api_key text NOT NULL CHECK (char_length(api_key) BETWEEN 20 AND 200),
  key_hint text GENERATED ALWAYS AS (right(api_key, 4)) STORED,
  priority integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'ok', 'cooling', 'invalid', 'error')),
  cooldown_until timestamptz,
  last_error text NOT NULL DEFAULT '',
  last_used_at timestamptz,
  last_ok_at timestamptz,
  uses_today integer NOT NULL DEFAULT 0,
  uses_day date,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The secret column is never readable by the browser; admin can add, rename, reorder, switch on/off, replace and delete.
REVOKE ALL ON public.ai_keys FROM anon, authenticated;
GRANT SELECT (id, label, key_hint, priority, is_active, status, cooldown_until, last_error, last_used_at, last_ok_at, uses_today, uses_day, created_at) ON public.ai_keys TO authenticated;
GRANT INSERT, DELETE ON public.ai_keys TO authenticated;
GRANT UPDATE (label, api_key, priority, is_active) ON public.ai_keys TO authenticated;
GRANT ALL ON public.ai_keys TO service_role;
ALTER TABLE public.ai_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage ai keys" ON public.ai_keys;
CREATE POLICY "Admins manage ai keys" ON public.ai_keys FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

-- Replacing a key starts it fresh.
CREATE OR REPLACE FUNCTION public.ai_keys_reset_on_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.api_key IS DISTINCT FROM OLD.api_key THEN
    NEW.status := 'unknown'; NEW.cooldown_until := NULL; NEW.last_error := ''; NEW.uses_today := 0;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ai_keys_reset ON public.ai_keys;
CREATE TRIGGER ai_keys_reset BEFORE UPDATE ON public.ai_keys FOR EACH ROW EXECUTE FUNCTION public.ai_keys_reset_on_change();

-- Per-customer rule: AI always on / never, by phone number (last 10 digits).
CREATE TABLE IF NOT EXISTS public.ai_phone_rules (
  phone_digits text PRIMARY KEY CHECK (char_length(phone_digits) = 10),
  mode text NOT NULL CHECK (mode IN ('on', 'off')),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.ai_phone_rules FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_phone_rules TO authenticated;
GRANT ALL ON public.ai_phone_rules TO service_role;
ALTER TABLE public.ai_phone_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage ai phone rules" ON public.ai_phone_rules;
CREATE POLICY "Admins manage ai phone rules" ON public.ai_phone_rules FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

-- Chat fields used by the AI.
ALTER TABLE public.support_chats
  ADD COLUMN IF NOT EXISTS ai_mode text NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS needs_human boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_replies integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ai_typing_until timestamptz,
  ADD COLUMN IF NOT EXISTS ai_paused_until timestamptz;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'support_chats_ai_mode_check') THEN
    ALTER TABLE public.support_chats ADD CONSTRAINT support_chats_ai_mode_check CHECK (ai_mode IN ('auto', 'on', 'off'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS support_chats_needs_human_idx ON public.support_chats(needs_human) WHERE needs_human;

-- Messages can now come from the AI assistant.
DO $$
DECLARE _c text;
BEGIN
  FOR _c IN SELECT conname FROM pg_constraint WHERE conrelid = 'public.support_messages'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%sender%' AND pg_get_constraintdef(oid) NOT LIKE '%body%' LOOP
    EXECUTE format('ALTER TABLE public.support_messages DROP CONSTRAINT %I', _c);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_sender_ok') THEN
    ALTER TABLE public.support_messages ADD CONSTRAINT support_messages_sender_ok CHECK (sender IN ('customer', 'admin', 'ai'));
  END IF;
END $$;

-- Counters: AI replies reach the customer but do not clear the team's unread count; a human reply resolves "needs human" and pauses the AI.
CREATE OR REPLACE FUNCTION public.support_after_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pause integer;
BEGIN
  IF NEW.sender = 'customer' THEN
    UPDATE support_chats SET unread_admin = unread_admin + 1, last_sender = 'customer', last_message_at = NEW.created_at, status = 'open' WHERE id = NEW.chat_id;
  ELSIF NEW.sender = 'ai' THEN
    UPDATE support_chats SET unread_customer = unread_customer + 1, last_sender = 'ai', last_message_at = NEW.created_at, status = 'open' WHERE id = NEW.chat_id;
  ELSE
    SELECT pause_hours INTO _pause FROM ai_settings WHERE id = 1;
    UPDATE support_chats SET unread_customer = unread_customer + 1, last_sender = 'admin', last_message_at = NEW.created_at, status = 'open',
      needs_human = false,
      ai_paused_until = CASE WHEN coalesce(_pause, 6) = 0 THEN '9999-12-31'::timestamptz ELSE NEW.created_at + make_interval(hours => coalesce(_pause, 6)) END
    WHERE id = NEW.chat_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.support_after_message() FROM PUBLIC, anon, authenticated;

-- The customer's window also learns about typing and hand-over.
CREATE OR REPLACE FUNCTION public.support_get(_chat uuid, _token uuid, _mark boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c support_chats;
BEGIN
  SELECT * INTO _c FROM support_chats WHERE id = _chat AND (token = _token OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid())));
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF _mark AND _c.unread_customer > 0 THEN
    UPDATE support_chats SET unread_customer = 0, customer_read_at = now() WHERE id = _chat;
    _c.unread_customer := 0;
  END IF;
  RETURN jsonb_build_object(
    'id', _c.id, 'status', _c.status, 'blocked', _c.blocked, 'unread', _c.unread_customer, 'admin_read_at', _c.admin_read_at,
    'ai_typing', coalesce(_c.ai_typing_until > now(), false), 'needs_human', _c.needs_human,
    'topic', _c.topic, 'product_name', _c.product_name, 'order_number', _c.order_number, 'customer_name', _c.customer_name,
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'image_path', m.image_path, 'created_at', m.created_at) ORDER BY m.created_at), '[]'::jsonb)
                 FROM (SELECT * FROM support_messages WHERE chat_id = _chat ORDER BY created_at DESC LIMIT 200) m));
END $$;
REVOKE ALL ON FUNCTION public.support_get(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_get(uuid, uuid, boolean) TO anon, authenticated;

-- "Talk to a person": hands the chat to the team and stops the AI until a human replies.
CREATE OR REPLACE FUNCTION public.support_request_human(_chat uuid, _token uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c support_chats;
BEGIN
  SELECT * INTO _c FROM support_chats WHERE id = _chat AND (token = _token OR (user_id IS NOT NULL AND user_id = (SELECT auth.uid())));
  IF NOT FOUND THEN RAISE EXCEPTION 'Chat not found.'; END IF;
  IF _c.blocked OR _c.needs_human THEN RETURN; END IF;
  UPDATE support_chats SET needs_human = true, ai_paused_until = '9999-12-31'::timestamptz WHERE id = _chat;
  INSERT INTO support_messages (chat_id, sender, body) VALUES (_chat, 'ai', 'I have asked our team to reply to you. They will answer as soon as possible.');
END $$;
REVOKE ALL ON FUNCTION public.support_request_human(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.support_request_human(uuid, uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
