-- ============================================================
-- Activo VE - Ciclo logistico completo en la economia
-- Aplica sobre una base creada con 20261121_init_schema.sql.
-- Si se instala desde cero, el esquema inicial ya incluye estos cambios;
-- este archivo es idempotente para no romper ese caso.
-- ============================================================

BEGIN;

-- 1. ETA de retorno del taller a la planta solicitante
ALTER TABLE public.fletes_retorno
  ADD COLUMN IF NOT EXISTS eta_retorno_horas NUMERIC;

UPDATE public.fletes_retorno
   SET eta_retorno_horas = eta_horas
 WHERE eta_retorno_horas IS NULL;

ALTER TABLE public.fletes_retorno
  ALTER COLUMN eta_retorno_horas SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'fletes_eta_retorno_positiva'
       AND conrelid = 'public.fletes_retorno'::regclass
  ) THEN
    ALTER TABLE public.fletes_retorno
      ADD CONSTRAINT fletes_eta_retorno_positiva
      CHECK (eta_retorno_horas > 0);
  END IF;
END;
$$;

COMMENT ON COLUMN public.fletes_retorno.eta_horas IS
  'ETA de ida desde el origen de la carga hasta el taller en Valencia.';
COMMENT ON COLUMN public.fletes_retorno.eta_retorno_horas IS
  'ETA de retorno desde el taller hasta la planta que solicito el repuesto.';
COMMENT ON COLUMN public.ordenes_criticas.horas_parada_evitadas IS
  'Horas de parada del escenario base sin plataforma; la economia descuenta el ciclo logistico.';

-- 1b. Tarifas de la formula Uber para el costo logistico
ALTER TABLE public.fletes_retorno
  ADD COLUMN IF NOT EXISTS tarifa_base_usd NUMERIC;

ALTER TABLE public.fletes_retorno
  ADD COLUMN IF NOT EXISTS tarifa_hora_usd NUMERIC;

UPDATE public.fletes_retorno
   SET tarifa_base_usd = 0
 WHERE tarifa_base_usd IS NULL;

UPDATE public.fletes_retorno
   SET tarifa_hora_usd = 0
 WHERE tarifa_hora_usd IS NULL;

ALTER TABLE public.fletes_retorno
  ALTER COLUMN tarifa_base_usd SET NOT NULL;

ALTER TABLE public.fletes_retorno
  ALTER COLUMN tarifa_hora_usd SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'fletes_tarifas_uber_validas'
       AND conrelid = 'public.fletes_retorno'::regclass
  ) THEN
    ALTER TABLE public.fletes_retorno
      ADD CONSTRAINT fletes_tarifas_uber_validas
      CHECK (tarifa_base_usd >= 0 AND tarifa_hora_usd >= 0);
  END IF;
END;
$$;

COMMENT ON COLUMN public.fletes_retorno.tarifa_base_usd IS
  'Tarifa base del flete (formula Uber): costo = base + tarifa_hora * horas.';
COMMENT ON COLUMN public.fletes_retorno.tarifa_hora_usd IS
  'Tarifa por hora del flete (formula Uber): se aplica al tiempo ida + retorno.';

-- 2. Vista operativa con el ciclo ida + fabricacion + retorno
-- Se recrean las vistas para admitir las nuevas columnas del ciclo.
DROP VIEW IF EXISTS public.v_resumen_operacion;
DROP VIEW IF EXISTS public.v_ordenes_operativas;

CREATE OR REPLACE VIEW public.v_ordenes_operativas
WITH (security_invoker = true)
AS
SELECT
  o.*,
  t.nombre AS taller_nombre,
  t.zona_industrial AS taller_zona,
  t.tiempo_fabricacion_hrs AS taller_tiempo_hrs,
  t.tarifa_estimada_usd AS taller_tarifa_usd,
  f.codigo_unidad AS flete_codigo,
  f.empresa_transporte AS flete_empresa,
  f.ruta_corredor AS flete_ruta,
  f.tarifa_regular_usd AS flete_tarifa_regular_usd,
  f.tarifa_retorno_usd AS flete_tarifa_retorno_usd,
  f.tarifa_base_usd AS flete_tarifa_base_usd,
  f.tarifa_hora_usd AS flete_tarifa_hora_usd,
  f.eta_horas AS flete_eta_horas,
  f.eta_horas AS flete_eta_ida_taller_hrs,
  f.eta_retorno_horas AS flete_eta_retorno_empresa_hrs,
  g.nombre AS galpon_nombre,
  g.sector_valencia AS galpon_sector,
  tec.nombre AS tecnico_nombre,
  tec.especialidad AS tecnico_especialidad,
  ROUND(
    COALESCE(f.eta_horas, 0)
    + COALESCE(t.tiempo_fabricacion_hrs, 0)
    + COALESCE(f.eta_retorno_horas, 0),
    2
  ) AS tiempo_total_ciclo_hrs,
  ROUND(
    o.horas_parada_evitadas
    - (
      COALESCE(f.eta_horas, 0)
      + COALESCE(t.tiempo_fabricacion_hrs, 0)
      + COALESCE(f.eta_retorno_horas, 0)
    ),
    2
  ) AS horas_parada_netas,
  ROUND(o.costo_parada_hora_usd * o.horas_parada_evitadas, 2)
    AS valor_parada_evitada_usd,
  ROUND(
    o.costo_parada_hora_usd * (
      COALESCE(f.eta_horas, 0)
      + COALESCE(t.tiempo_fabricacion_hrs, 0)
      + COALESCE(f.eta_retorno_horas, 0)
    ),
    2
  ) AS costo_parada_ciclo_usd,
  ROUND(
    COALESCE(f.tarifa_base_usd, 0)
    + COALESCE(f.tarifa_hora_usd, 0) * (
      COALESCE(f.eta_horas, 0) + COALESCE(f.eta_retorno_horas, 0)
    ),
    2
  ) AS costo_logistica_usd,
  ROUND(COALESCE(t.tarifa_estimada_usd, 0), 2)
    AS costo_fabricacion_usd,
  ROUND(
    (o.costo_parada_hora_usd * o.horas_parada_evitadas)
    - (
      o.costo_parada_hora_usd * (
        COALESCE(f.eta_horas, 0)
        + COALESCE(t.tiempo_fabricacion_hrs, 0)
        + COALESCE(f.eta_retorno_horas, 0)
      )
    )
    - (
      COALESCE(f.tarifa_base_usd, 0)
      + COALESCE(f.tarifa_hora_usd, 0) * (
        COALESCE(f.eta_horas, 0) + COALESCE(f.eta_retorno_horas, 0)
      )
    )
    - COALESCE(t.tarifa_estimada_usd, 0),
    2
  ) AS impacto_neto_usd
FROM public.ordenes_criticas o
LEFT JOIN public.talleres t ON t.id = o.taller_id
LEFT JOIN public.fletes_retorno f ON f.id = o.flete_id
LEFT JOIN public.galpones_pulmon g ON g.id = o.galpon_id
LEFT JOIN public.tecnicos_certificados tec ON tec.id = o.tecnico_id;

COMMENT ON VIEW public.v_ordenes_operativas IS
  'Ordenes enriquecidas con recursos asignados, ciclo logistico y ahorro estimado.';
COMMENT ON COLUMN public.v_ordenes_operativas.tiempo_total_ciclo_hrs IS
  'ETA ida al taller + fabricacion + ETA de retorno a la planta solicitante.';
COMMENT ON COLUMN public.v_ordenes_operativas.costo_logistica_usd IS
  'Costo logistico con formula Uber: tarifa_base + tarifa_hora * (ida + retorno).';
COMMENT ON COLUMN public.v_ordenes_operativas.impacto_neto_usd IS
  'Parada evitada del escenario base - parada durante el ciclo - costo logistico - fabricacion.';

CREATE OR REPLACE VIEW public.v_resumen_operacion
WITH (security_invoker = true)
AS
SELECT
  COUNT(*)::INT AS total_ordenes,
  COUNT(*) FILTER (WHERE estado = 'abierta')::INT AS ordenes_abiertas,
  COUNT(*) FILTER (WHERE estado = 'en_proceso')::INT AS ordenes_en_proceso,
  COUNT(*) FILTER (WHERE estado = 'completada')::INT AS ordenes_completadas,
  COALESCE(SUM(costo_logistica_usd), 0) AS costo_logistica_total_usd,
  COALESCE(SUM(valor_parada_evitada_usd), 0) AS valor_parada_evitada_total_usd,
  COALESCE(SUM(impacto_neto_usd), 0) AS impacto_neto_total_usd,
  COALESCE(SUM(costo_parada_ciclo_usd), 0) AS costo_parada_ciclo_total_usd
FROM public.v_ordenes_operativas;

COMMENT ON VIEW public.v_resumen_operacion IS
  'KPI agregado para el tablero del demo.';

GRANT SELECT ON public.v_ordenes_operativas, public.v_resumen_operacion
  TO anon, authenticated, service_role;

COMMIT;
