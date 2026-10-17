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
