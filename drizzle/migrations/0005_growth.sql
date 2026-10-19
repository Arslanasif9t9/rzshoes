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
