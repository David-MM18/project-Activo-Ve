-- ============================================================
-- Activo VE - Reset del demo
-- Uso: pegar en Supabase SQL Editor y ejecutar antes de presentar.
-- Devuelve un resumen de los registros recargados.
-- ============================================================

SELECT public.reset_demo_data() AS reset;

-- Verificacion rapida del estado inicial
SELECT
  o.codigo_orden,
  o.estado,
  t.nombre AS taller_disponible,
  f.codigo_unidad AS flete_disponible,
  tec.nombre AS tecnico_disponible
FROM public.ordenes_criticas o
LEFT JOIN public.talleres t ON t.id = o.taller_id
LEFT JOIN public.fletes_retorno f ON f.id = o.flete_id
LEFT JOIN public.tecnicos_certificados tec ON tec.id = o.tecnico_id;

SELECT * FROM public.v_resumen_operacion;
