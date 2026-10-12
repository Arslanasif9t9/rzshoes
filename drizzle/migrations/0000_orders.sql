CREATE TYPE public.order_status AS ENUM ('pending','confirmed','shipped','delivered','cancelled');

CREATE SEQUENCE public.order_number_seq START 1001;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT ('RZ' || nextval('public.order_number_seq')::text),
  customer_name text NOT NULL,
  phone text NOT NULL,
  city text NOT NULL,
  address text NOT NULL,
  notes text NOT NULL DEFAULT '',
  status public.order_status NOT NULL DEFAULT 'pending',
  payment_method text NOT NULL DEFAULT 'cod',
  subtotal integer NOT NULL,
  delivery_fee integer NOT NULL DEFAULT 0,
  total integer NOT NULL,
  admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  sku text NOT NULL,
  name text NOT NULL,
  image_url text,
  size text NOT NULL DEFAULT '',
  unit_price integer NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 20),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_order_id_idx ON public.order_items(order_id);

GRANT SELECT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT SELECT, DELETE ON public.order_items TO authenticated;
GRANT ALL ON public.orders, public.order_items TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage orders" ON public.orders FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
CREATE POLICY "Admins manage order items" ON public.order_items FOR ALL TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin')) WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Customers place orders through this function; prices come from the products table, never the browser.
CREATE OR REPLACE FUNCTION public.place_order(_customer jsonb, _items jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _order_id uuid; _number text; _subtotal integer := 0; _fee integer; _item jsonb; _p record; _qty integer;
  _name text := btrim(coalesce(_customer->>'name','')); _phone text := btrim(coalesce(_customer->>'phone',''));
  _city text := btrim(coalesce(_customer->>'city','')); _address text := btrim(coalesce(_customer->>'address',''));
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

  _fee := CASE WHEN _subtotal >= 5000 THEN 0 ELSE 250 END;
  UPDATE orders SET subtotal = _subtotal, delivery_fee = _fee, total = _subtotal + _fee WHERE id = _order_id;
  RETURN _number;
END $$;
REVOKE ALL ON FUNCTION public.place_order(jsonb, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.place_order(jsonb, jsonb) TO anon, authenticated;