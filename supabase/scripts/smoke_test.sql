-- ============================================================
-- Activo VE - Smoke test transaccional del backend
-- Uso: Supabase SQL Editor o `psql -f`.
-- Todo el test termina en ROLLBACK: no altera el demo.
-- ============================================================

BEGIN;

SELECT public.reset_demo_data();

DO $$
DECLARE
  v_orden public.ordenes_criticas;
  v_estado_flete TEXT;
  v_taller_disponible BOOLEAN;
  v_tecnico_disponible BOOLEAN;
BEGIN
  -- 1. Matching atomico del caso principal
  v_orden := public.asignar_matching_orden(
    'e0000000-0000-4000-8000-000000000001'::UUID, -- ORD-VAL-001
    'a0000000-0000-4000-8000-000000000001'::UUID, -- Metalmecanica Carabobo
    'b0000000-0000-4000-8000-000000000001'::UUID, -- ARC-402
    NULL,
    'd0000000-0000-4000-8000-000000000001'::UUID, -- Carlos Mendoza
    '{"prueba": true}'::JSONB,
    false,
    true
  );

  IF v_orden.estado <> 'en_proceso' THEN
    RAISE EXCEPTION 'Fallo: la orden quedo en estado %', v_orden.estado;
  END IF;

  SELECT estado INTO v_estado_flete
    FROM public.fletes_retorno
   WHERE id = 'b0000000-0000-4000-8000-000000000001';

  SELECT disponible INTO v_taller_disponible
    FROM public.talleres
   WHERE id = 'a0000000-0000-4000-8000-000000000001';

  SELECT disponible INTO v_tecnico_disponible
    FROM public.tecnicos_certificados
   WHERE id = 'd0000000-0000-4000-8000-000000000001';

  IF v_estado_flete <> 'reservado' THEN
    RAISE EXCEPTION 'Fallo: el flete no fue reservado (estado %)', v_estado_flete;
  END IF;

  IF v_taller_disponible OR v_tecnico_disponible THEN
    RAISE EXCEPTION 'Fallo: taller o tecnico no fueron bloqueados';
  END IF;

  -- 2. Cierre de la orden
  v_orden := public.completar_orden_critica(
    'e0000000-0000-4000-8000-000000000001'::UUID
  );

  IF v_orden.estado <> 'completada' THEN
    RAISE EXCEPTION 'Fallo: la orden no se completo (estado %)', v_orden.estado;
  END IF;

  SELECT disponible INTO v_taller_disponible
    FROM public.talleres
   WHERE id = 'a0000000-0000-4000-8000-000000000001';

  IF NOT v_taller_disponible THEN
    RAISE EXCEPTION 'Fallo: el taller no fue liberado al completar';
  END IF;

  RAISE NOTICE 'Smoke test OK: matching, reserva y cierre funcionan.';
END;
$$;

SELECT * FROM public.v_ordenes_operativas;
SELECT * FROM public.v_resumen_operacion;

ROLLBACK;
