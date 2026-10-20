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
