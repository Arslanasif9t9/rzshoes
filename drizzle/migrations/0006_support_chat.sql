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
