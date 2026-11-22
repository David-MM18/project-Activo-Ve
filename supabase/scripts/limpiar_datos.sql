-- ============================================================
-- Activo VE - Limpia los datos de las vistas.
--  Borra cuentas, plantas, talleres, rutas, pedidos, envíos, cobros, chats, notificaciones,
--  inventario, códigos de entrega y favoritos. Conserva el esquema, las funciones y
--  configuracion_plataforma (IVA, comisiones y recargo).
-- Después se carga la demo con scripts/datos_simulados.sql.
-- ============================================================

BEGIN;

TRUNCATE TABLE
  public.proveedores_favoritos,
  public.codigos_entrega,
  public.cobros,
  public.envios,
  public.mensajes_chat,
  public.notificaciones,
  public.solicitudes_cotizacion,
  public.ordenes_criticas,
  public.inventario_talleres,
  public.fletes_retorno,
  public.talleres,
  public.plantas,
  public.perfiles
RESTART IDENTITY CASCADE;

COMMIT;
