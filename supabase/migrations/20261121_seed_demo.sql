-- ============================================================
-- Activo VE - Datos semilla y reset reproducible del demo
-- Ejecutar despues de 20261121_init_schema.sql
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.reset_demo_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_taller_metalmecanica CONSTANT UUID := 'a0000000-0000-4000-8000-000000000001';
  v_taller_los_guayos   CONSTANT UUID := 'a0000000-0000-4000-8000-000000000002';
  v_taller_precision    CONSTANT UUID := 'a0000000-0000-4000-8000-000000000003';
  v_flete_arc           CONSTANT UUID := 'b0000000-0000-4000-8000-000000000001';
  v_flete_puerto        CONSTANT UUID := 'b0000000-0000-4000-8000-000000000002';
  v_flete_ccs           CONSTANT UUID := 'b0000000-0000-4000-8000-000000000003';
  v_flete_val           CONSTANT UUID := 'b0000000-0000-4000-8000-000000000004';
  v_galpon_san_diego    CONSTANT UUID := 'c0000000-0000-4000-8000-000000000001';
  v_galpon_los_guayos   CONSTANT UUID := 'c0000000-0000-4000-8000-000000000002';
  v_tecnico_carlos      CONSTANT UUID := 'd0000000-0000-4000-8000-000000000001';
  v_tecnico_rafael      CONSTANT UUID := 'd0000000-0000-4000-8000-000000000002';
  v_orden_001           CONSTANT UUID := 'e0000000-0000-4000-8000-000000000001';
BEGIN
  -- Limpieza completa del estado del demo. El orden respeta las FK.
  DELETE FROM public.ordenes_criticas;
  DELETE FROM public.fletes_retorno;
  DELETE FROM public.galpones_pulmon;
  DELETE FROM public.tecnicos_certificados;
  DELETE FROM public.talleres;

  -- Industria + contratistas
  INSERT INTO public.talleres (
    id, nombre, zona_industrial, procesos, materiales_maneja,
    tiempo_fabricacion_hrs, tarifa_estimada_usd, disponible
  ) VALUES
    (
      v_taller_metalmecanica,
      'Metalmecánica Carabobo C.A.',
      'ZI Castillito, Valencia',
      ARRAY['torno', 'fresado', 'reductores'],
      ARRAY['Acero AISI 4140', 'Acero 1045'],
      18, 950, true
    ),
    (
      v_taller_los_guayos,
      'Torrefactora y Mecanizados Los Guayos',
      'Los Guayos, Valencia',
      ARRAY['torno', 'mandrinado', 'soldadura'],
      ARRAY['Acero AISI 4140', 'Hierro fundido'],
      24, 1100, true
    ),
    (
      v_taller_precision,
      'Precisión Industrial Valencia',
      'ZI Municipal Norte, Valencia',
      ARRAY['fresado', 'rectificado', 'engranes'],
      ARRAY['Acero inoxidable', 'Bronce'],
      16, 1250, true
    );

  -- Logistica de retorno
  INSERT INTO public.fletes_retorno (
    id, codigo_unidad, empresa_transporte, tipo_unidad, ruta_corredor,
    espacio_disponible_pct, tarifa_regular_usd, tarifa_retorno_usd,
    tarifa_base_usd, tarifa_hora_usd, eta_horas, eta_retorno_horas, estado
  ) VALUES
    (
      v_flete_arc, 'ARC-402', 'TransCarga Central', 'Furgón 24t',
      'Caracas -> Valencia (ARC)', 40, 420, 210, 50, 100, 2.5, 2.5, 'en_ruta'
    ),
    (
      v_flete_puerto, 'PTO-118', 'Logística del Puerto', 'Plataforma 30t',
      'Puerto Cabello -> Valencia', 55, 360, 180, 40, 90, 1.5, 1.5, 'en_ruta'
    ),
    (
      v_flete_ccs, 'CCS-889', 'Rutas del Centro', 'Camión NPR',
      'Caracas -> Valencia (ARC)', 30, 280, 150, 40, 80, 3.0, 3.0, 'en_ruta'
    ),
    (
      v_flete_val, 'VAL-510', 'Carga Express Carabobo', 'Furgón 16t',
      'Valencia -> Caracas (ARC)', 50, 400, 200, 50, 85, 2.5, 2.5, 'en_ruta'
    );

  -- Bienes raices / puntos de consolidacion
  INSERT INTO public.galpones_pulmon (
    id, nombre, sector_valencia, funcion, capacidad_disponible_m2, disponible
  ) VALUES
    (
      v_galpon_san_diego, 'Galpón Pulmón San Diego - ARC',
      'San Diego / Distribuidor', 'cross_docking', 650, true
    ),
    (
      v_galpon_los_guayos, 'Patio y Almacén Los Guayos',
      'Los Guayos, Valencia', 'consolidacion_carga', 1200, true
    );

  -- RRHH / capacitacion
  INSERT INTO public.tecnicos_certificados (
    id, nombre, especialidad, certificacion, disponible
  ) VALUES
    (
      v_tecnico_carlos, 'Carlos Mendoza',
      'Montaje de ejes, reductores y alineación en planta',
      'Seguridad Industrial + Mecánica Rotativa', true
    ),
    (
      v_tecnico_rafael, 'Rafael Castellanos',
      'Alineación láser y puesta en marcha de líneas',
      'Mantenimiento Industrial Certificado', true
    );

  -- Orden critica inicial del guion de 3 minutos.
  -- 48 h es la parada estimada sin plataforma; la economia descuenta el ciclo.
  INSERT INTO public.ordenes_criticas (
    id, codigo_orden, planta_nombre, ubicacion_planta, descripcion_falla,
    costo_parada_hora_usd, horas_parada_evitadas, diagnostico_ia,
    taller_id, flete_id, galpon_id, tecnico_id,
    requiere_cross_docking, requiere_tecnico_planta, estado, created_at
  ) VALUES (
    v_orden_001,
    'ORD-VAL-001',
    'Alimentos del Centro C.A.',
    'Zona Industrial de Valencia',
    'Se fracturó el eje sinfín del reductor principal en la línea de empaque; la planta arriesga parada crítica y requiere fabricación urgente en Valencia e insumo de acero desde Caracas.',
    1500,
    48,
    NULL,
    NULL, NULL, NULL, NULL,
    false,
    true,
    'abierta',
    now()
  );

  RETURN jsonb_build_object(
    'ok', true,
    'orden_id', v_orden_001,
    'codigo_orden', 'ORD-VAL-001',
    'talleres', (SELECT COUNT(*) FROM public.talleres),
    'fletes', (SELECT COUNT(*) FROM public.fletes_retorno),
    'galpones', (SELECT COUNT(*) FROM public.galpones_pulmon),
    'tecnicos', (SELECT COUNT(*) FROM public.tecnicos_certificados),
    'ordenes', (SELECT COUNT(*) FROM public.ordenes_criticas)
  );
END;
$$;

COMMENT ON FUNCTION public.reset_demo_data() IS
  'Borra y recarga todos los datos del demo con UUID estables para ensayar la presentacion.';

REVOKE ALL ON FUNCTION public.reset_demo_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_demo_data() TO service_role;

-- Carga inicial. El mismo RPC se usa para resetear el demo antes de presentar.
SELECT public.reset_demo_data();

COMMIT;
