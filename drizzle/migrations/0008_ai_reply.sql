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
