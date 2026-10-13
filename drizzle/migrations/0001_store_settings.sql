-- Store settings (single row). Admin controls delivery fee + free-delivery threshold.
CREATE TABLE public.store_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  delivery_fee integer NOT NULL DEFAULT 250 CHECK (delivery_fee >= 0),
  free_delivery_threshold integer CHECK (free_delivery_threshold IS NULL OR free_delivery_threshold >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.store_settings (id, delivery_fee, free_delivery_threshold) VALUES (1, 250, 5000);

GRANT SELECT ON public.store_settings TO anon, authenticated;
GRANT UPDATE ON public.store_settings TO authenticated;
GRANT ALL ON public.store_settings TO service_role;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read store settings" ON public.store_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins update store settings" ON public.store_settings FOR UPDATE TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
CREATE TRIGGER store_settings_set_updated_at BEFORE UPDATE ON public.store_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- place_order now reads the delivery rule from store_settings instead of hardcoded 250 / 5000.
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

  INSERT INTO orders (customer_name, phone, city, address, notes, subtotal, total)
  VALUES (_name, _phone, _city, _address, left(coalesce(_customer->>'notes',''), 500), 0, 0)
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
