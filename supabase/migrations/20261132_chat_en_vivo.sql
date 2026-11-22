-- ============================================================
-- Activo VE - Chat en vivo.
--  El chat de cada solicitud (ChatModal) se suscribe a los INSERT de mensajes_chat con
--  Supabase Realtime. Para que la base envíe esos cambios, la tabla debe estar en la
--  publicación supabase_realtime. Sin esto, el chat solo se actualiza al reabrirlo.
-- Idempotente: no falla si la tabla ya está publicada.
-- ============================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'mensajes_chat'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.mensajes_chat;
  END IF;
END
$$;

COMMIT;
