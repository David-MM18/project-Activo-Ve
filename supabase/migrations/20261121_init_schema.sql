-- ============================================================
-- Activo VE - Backend B2B
-- Corredor Puerto Cabello - Valencia - Caracas
-- Migracion inicial: tablas, restricciones, indices, RLS y RPC
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- 1. TABLAS DEL SECTOR
-- ============================================================

CREATE TABLE IF NOT EXISTS public.talleres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  zona_industrial TEXT NOT NULL,
  procesos TEXT[] NOT NULL,
  materiales_maneja TEXT[] NOT NULL,
  tiempo_fabricacion_hrs NUMERIC NOT NULL,
  tarifa_estimada_usd NUMERIC NOT NULL,
  disponible BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT talleres_nombre_key UNIQUE (nombre),
  CONSTRAINT talleres_tiempo_positivo CHECK (tiempo_fabricacion_hrs > 0),
  CONSTRAINT talleres_tarifa_positiva CHECK (tarifa_estimada_usd >= 0),
  CONSTRAINT talleres_procesos_no_vacios CHECK (cardinality(procesos) > 0),
  CONSTRAINT talleres_materiales_no_vacios CHECK (cardinality(materiales_maneja) > 0)
);

CREATE TABLE IF NOT EXISTS public.fletes_retorno (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_unidad TEXT NOT NULL,
  empresa_transporte TEXT NOT NULL,
  tipo_unidad TEXT NOT NULL,
  ruta_corredor TEXT NOT NULL,
  espacio_disponible_pct INT NOT NULL,
  tarifa_regular_usd NUMERIC NOT NULL,
  tarifa_retorno_usd NUMERIC NOT NULL,
  tarifa_base_usd NUMERIC NOT NULL,
  tarifa_hora_usd NUMERIC NOT NULL,
  eta_horas NUMERIC NOT NULL,
  eta_retorno_horas NUMERIC NOT NULL,
  estado TEXT NOT NULL DEFAULT 'en_ruta',
  CONSTRAINT fletes_codigo_unidad_key UNIQUE (codigo_unidad),
  CONSTRAINT fletes_espacio_valido CHECK (espacio_disponible_pct BETWEEN 1 AND 100),
  CONSTRAINT fletes_tarifas_validas CHECK (
    tarifa_regular_usd >= 0
    AND tarifa_retorno_usd >= 0
    AND tarifa_retorno_usd <= tarifa_regular_usd
  ),
  CONSTRAINT fletes_tarifas_uber_validas CHECK (
    tarifa_base_usd >= 0
    AND tarifa_hora_usd >= 0
  ),
  CONSTRAINT fletes_eta_positiva CHECK (eta_horas > 0),
  CONSTRAINT fletes_eta_retorno_positiva CHECK (eta_retorno_horas > 0),
  CONSTRAINT fletes_estado_valido CHECK (
    estado IN ('en_ruta', 'reservado', 'completado')
  )
);

CREATE TABLE IF NOT EXISTS public.galpones_pulmon (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  sector_valencia TEXT NOT NULL,
  funcion TEXT NOT NULL,
  capacidad_disponible_m2 INT NOT NULL,
  disponible BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT galpones_nombre_key UNIQUE (nombre),
  CONSTRAINT galpones_capacidad_positiva CHECK (capacidad_disponible_m2 > 0),
  CONSTRAINT galpones_funcion_valida CHECK (
    funcion IN ('cross_docking', 'resguardo_insumos', 'consolidacion_carga')
  )
);

CREATE TABLE IF NOT EXISTS public.tecnicos_certificados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  especialidad TEXT NOT NULL,
  certificacion TEXT NOT NULL,
  disponible BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT tecnicos_nombre_key UNIQUE (nombre)
);

CREATE TABLE IF NOT EXISTS public.ordenes_criticas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_orden TEXT NOT NULL,
  planta_nombre TEXT NOT NULL,
  ubicacion_planta TEXT NOT NULL,
  descripcion_falla TEXT NOT NULL,
  costo_parada_hora_usd NUMERIC NOT NULL DEFAULT 1500,
  horas_parada_evitadas NUMERIC NOT NULL DEFAULT 18,
  diagnostico_ia JSONB,
  taller_id UUID REFERENCES public.talleres(id) ON DELETE SET NULL,
  flete_id UUID REFERENCES public.fletes_retorno(id) ON DELETE SET NULL,
  galpon_id UUID REFERENCES public.galpones_pulmon(id) ON DELETE SET NULL,
  tecnico_id UUID REFERENCES public.tecnicos_certificados(id) ON DELETE SET NULL,
  requiere_cross_docking BOOLEAN NOT NULL DEFAULT false,
  requiere_tecnico_planta BOOLEAN NOT NULL DEFAULT true,
  estado TEXT NOT NULL DEFAULT 'abierta',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ordenes_codigo_key UNIQUE (codigo_orden),
  CONSTRAINT ordenes_costo_parada_positivo CHECK (costo_parada_hora_usd > 0),
  CONSTRAINT ordenes_horas_parada_positivas CHECK (horas_parada_evitadas > 0),
  CONSTRAINT ordenes_estado_valido CHECK (
    estado IN ('abierta', 'en_proceso', 'completada')
  )
);

COMMENT ON TABLE public.talleres IS
  'Capacidad metalmecanica y contratistas del corredor industrial de Valencia.';
COMMENT ON TABLE public.fletes_retorno IS
  'Unidades con espacio disponible en el eje Puerto Cabello - Valencia - Caracas.';
COMMENT ON COLUMN public.fletes_retorno.tarifa_base_usd IS
  'Tarifa base del flete (formula Uber): costo = base + tarifa_hora * horas.';
COMMENT ON COLUMN public.fletes_retorno.tarifa_hora_usd IS
  'Tarifa por hora del flete (formula Uber): se aplica al tiempo ida + retorno.';
COMMENT ON COLUMN public.fletes_retorno.eta_horas IS
  'ETA de ida desde el origen de la carga hasta el taller en Valencia.';
COMMENT ON COLUMN public.fletes_retorno.eta_retorno_horas IS
  'ETA de retorno desde el taller hasta la planta que solicito el repuesto.';
COMMENT ON TABLE public.galpones_pulmon IS
  'Puntos de consolidacion, cross-docking y resguardo en Valencia.';
COMMENT ON TABLE public.tecnicos_certificados IS
  'Talento tecnico certificado disponible para planta y maniobras.';
COMMENT ON TABLE public.ordenes_criticas IS
  'Orden unificada que conecta diagnostico, taller, flete, galpon y tecnico.';
COMMENT ON COLUMN public.ordenes_criticas.diagnostico_ia IS
  'Diagnostico estructurado, matching sugerido y economia calculada por la Edge Function.';
COMMENT ON COLUMN public.ordenes_criticas.horas_parada_evitadas IS
  'Horas de parada del escenario base sin plataforma; la economia descuenta el ciclo logistico.';

-- ============================================================
-- 2. INDICES PARA MATCHING Y TABLERO
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_talleres_disponibles
  ON public.talleres (tiempo_fabricacion_hrs, tarifa_estimada_usd)
  WHERE disponible = true;

CREATE INDEX IF NOT EXISTS idx_talleres_procesos
  ON public.talleres USING GIN (procesos);

CREATE INDEX IF NOT EXISTS idx_talleres_materiales
  ON public.talleres USING GIN (materiales_maneja);

CREATE INDEX IF NOT EXISTS idx_fletes_estado_ruta
  ON public.fletes_retorno (estado, ruta_corredor)
  WHERE espacio_disponible_pct > 0;

CREATE INDEX IF NOT EXISTS idx_galpones_disponibles
  ON public.galpones_pulmon (funcion, capacidad_disponible_m2 DESC)
  WHERE disponible = true;

CREATE INDEX IF NOT EXISTS idx_tecnicos_disponibles
  ON public.tecnicos_certificados (especialidad)
  WHERE disponible = true;

CREATE INDEX IF NOT EXISTS idx_ordenes_estado_fecha
  ON public.ordenes_criticas (estado, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ordenes_diagnostico
  ON public.ordenes_criticas USING GIN (diagnostico_ia);

-- ============================================================
-- 3. RLS ABIERTO SOLO PARA EL HACKATHON
-- ADVERTENCIA: reemplazar por politicas por usuario antes de produccion.
-- ============================================================

ALTER TABLE public.talleres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fletes_retorno ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.galpones_pulmon ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tecnicos_certificados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ordenes_criticas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hackathon_acceso_total" ON public.talleres;
CREATE POLICY "hackathon_acceso_total" ON public.talleres
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "hackathon_acceso_total" ON public.fletes_retorno;
CREATE POLICY "hackathon_acceso_total" ON public.fletes_retorno
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "hackathon_acceso_total" ON public.galpones_pulmon;
CREATE POLICY "hackathon_acceso_total" ON public.galpones_pulmon
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "hackathon_acceso_total" ON public.tecnicos_certificados;
CREATE POLICY "hackathon_acceso_total" ON public.tecnicos_certificados
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "hackathon_acceso_total" ON public.ordenes_criticas;
CREATE POLICY "hackathon_acceso_total" ON public.ordenes_criticas
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- ============================================================
-- 4. VISTAS DE OPERACION Y METRICAS
-- ============================================================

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

-- Las vistas se crean despues del GRANT global, por eso se otorgan aparte.
GRANT SELECT ON public.v_ordenes_operativas, public.v_resumen_operacion
  TO anon, authenticated, service_role;

-- ============================================================
-- 5. RPC: ASIGNACION ATOMICA DEL MATCHING
-- ============================================================

CREATE OR REPLACE FUNCTION public.asignar_matching_orden(
  p_orden_id UUID,
  p_taller_id UUID,
  p_flete_id UUID,
  p_galpon_id UUID,
  p_tecnico_id UUID,
  p_diagnostico JSONB,
  p_requiere_cross_docking BOOLEAN DEFAULT false,
  p_requiere_tecnico_planta BOOLEAN DEFAULT true
)
RETURNS public.ordenes_criticas
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orden public.ordenes_criticas;
BEGIN
  SELECT *
    INTO v_orden
    FROM public.ordenes_criticas
   WHERE id = p_orden_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden % no encontrada', p_orden_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_orden.estado <> 'abierta' THEN
    RAISE EXCEPTION 'La orden % ya fue procesada (estado: %)',
      v_orden.codigo_orden, v_orden.estado
      USING ERRCODE = 'P0001';
  END IF;

  IF p_taller_id IS NOT NULL THEN
    PERFORM 1
      FROM public.talleres
     WHERE id = p_taller_id AND disponible = true
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El taller % no esta disponible', p_taller_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF p_flete_id IS NOT NULL THEN
    PERFORM 1
      FROM public.fletes_retorno
     WHERE id = p_flete_id
       AND estado = 'en_ruta'
       AND espacio_disponible_pct > 0
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El flete % no esta disponible', p_flete_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF p_galpon_id IS NOT NULL THEN
    PERFORM 1
      FROM public.galpones_pulmon
     WHERE id = p_galpon_id AND disponible = true
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El galpon % no esta disponible', p_galpon_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF p_tecnico_id IS NOT NULL THEN
    PERFORM 1
      FROM public.tecnicos_certificados
     WHERE id = p_tecnico_id AND disponible = true
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El tecnico % no esta disponible', p_tecnico_id
        USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE public.ordenes_criticas
     SET diagnostico_ia = COALESCE(p_diagnostico, diagnostico_ia),
         taller_id = p_taller_id,
         flete_id = p_flete_id,
         galpon_id = p_galpon_id,
         tecnico_id = p_tecnico_id,
         requiere_cross_docking = COALESCE(p_requiere_cross_docking, false),
         requiere_tecnico_planta = COALESCE(p_requiere_tecnico_planta, true),
         estado = 'en_proceso'
   WHERE id = p_orden_id
   RETURNING * INTO v_orden;

  IF p_taller_id IS NOT NULL THEN
    UPDATE public.talleres SET disponible = false WHERE id = p_taller_id;
  END IF;

  IF p_flete_id IS NOT NULL THEN
    UPDATE public.fletes_retorno SET estado = 'reservado' WHERE id = p_flete_id;
  END IF;

  IF p_galpon_id IS NOT NULL THEN
    UPDATE public.galpones_pulmon SET disponible = false WHERE id = p_galpon_id;
  END IF;

  IF p_tecnico_id IS NOT NULL THEN
    UPDATE public.tecnicos_certificados SET disponible = false WHERE id = p_tecnico_id;
  END IF;

  RETURN v_orden;
END;
$$;

REVOKE ALL ON FUNCTION public.asignar_matching_orden(
  UUID, UUID, UUID, UUID, UUID, JSONB, BOOLEAN, BOOLEAN
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.asignar_matching_orden(
  UUID, UUID, UUID, UUID, UUID, JSONB, BOOLEAN, BOOLEAN
) TO service_role;

-- ============================================================
-- 6. RPC: CIERRE DE ORDEN Y LIBERACION DE RECURSOS
-- ============================================================

CREATE OR REPLACE FUNCTION public.completar_orden_critica(p_orden_id UUID)
RETURNS public.ordenes_criticas
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orden public.ordenes_criticas;
BEGIN
  SELECT *
    INTO v_orden
    FROM public.ordenes_criticas
   WHERE id = p_orden_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden % no encontrada', p_orden_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_orden.estado = 'completada' THEN
    RETURN v_orden;
  END IF;

  UPDATE public.ordenes_criticas
     SET estado = 'completada'
   WHERE id = p_orden_id
   RETURNING * INTO v_orden;

  IF v_orden.taller_id IS NOT NULL THEN
    UPDATE public.talleres SET disponible = true WHERE id = v_orden.taller_id;
  END IF;

  IF v_orden.flete_id IS NOT NULL THEN
    UPDATE public.fletes_retorno
       SET estado = 'completado'
     WHERE id = v_orden.flete_id;
  END IF;

  IF v_orden.galpon_id IS NOT NULL THEN
    UPDATE public.galpones_pulmon SET disponible = true WHERE id = v_orden.galpon_id;
  END IF;

  IF v_orden.tecnico_id IS NOT NULL THEN
    UPDATE public.tecnicos_certificados SET disponible = true WHERE id = v_orden.tecnico_id;
  END IF;

  RETURN v_orden;
END;
$$;

REVOKE ALL ON FUNCTION public.completar_orden_critica(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.completar_orden_critica(UUID) TO service_role;

COMMIT;
