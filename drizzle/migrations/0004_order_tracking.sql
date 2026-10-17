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
