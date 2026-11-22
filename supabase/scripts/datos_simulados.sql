-- ============================================================
-- Activo VE - Datos simulados para demostración.
--
-- Deja tres cuentas, una por tipo de usuario, con inventario, una ruta de transporte
-- y una solicitud de ejemplo:
--   planta1@demo.com       comprador     (Alimentos del Centro)
--   taller1@demo.com       vendedor      (Metalmecánica Castillito)
--   transporte1@demo.com   transportista (Juan Pérez)
-- Contraseña de las tres: demo1234
--
-- Es idempotente: si se ejecuta de nuevo, no duplica cuentas ni datos.
-- Requiere las migraciones hasta 20261133 aplicadas.
--
-- Ejecutar:
--   supabase db query --file supabase/scripts/datos_simulados.sql --remote --yes
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Cuentas (registrar_perfil cifra la contraseña)
-- ------------------------------------------------------------
DO $$
DECLARE
  c JSONB;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements('[
    {"rol":"comprador","nombre":"Alimentos del Centro C.A.","correo":"planta1@demo.com","doc":"J-40000011-1","tel":"+58 241 555 0101","lat":10.1622,"lng":-67.9972,"dir":"Zona Industrial de Valencia, Carabobo","datos":{}},
    {"rol":"vendedor","nombre":"Metalmecánica Castillito C.A.","correo":"taller1@demo.com","doc":"J-50000011-1","tel":"+58 241 555 0201","lat":10.1931,"lng":-67.9781,"dir":"ZI Castillito, Valencia","datos":{"procesos":"torno, fresado, reductores","materiales":"acero AISI 4140, acero 1045","tiempo_fabricacion_hrs":"18","tarifa_estimada_usd":"950"}},
    {"rol":"transportista","nombre":"Juan Pérez","correo":"transporte1@demo.com","doc":"V-12000001","tel":"+58 414 555 0301","lat":10.4806,"lng":-66.9036,"dir":"Caracas","datos":{"vehiculo":"Chevrolet NPR 2020","placa":"AB123CD","carroceria":"Plataforma","carga_maxima_kg":4800,"tipos_carga":"acero, repuestos, maquinaria","restricciones":"sin materiales peligrosos","zona":"Caracas – Valencia"}}
  ]'::jsonb) LOOP
    IF NOT EXISTS (SELECT 1 FROM perfiles WHERE correo = c->>'correo') THEN
      PERFORM registrar_perfil(
        c->>'rol', c->>'nombre', c->>'correo', 'demo1234', c->>'doc', c->>'tel',
        c->'datos', (c->>'lat')::NUMERIC, (c->>'lng')::NUMERIC, c->>'dir'
      );
    END IF;
  END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 2. Inventario del taller de demostración
-- ------------------------------------------------------------
INSERT INTO public.inventario_talleres
  (taller_id, producto, categoria, descripcion, cantidad, unidad, precio_usd, disponible)
SELECT t.id, v.producto, v.categoria, v.descripcion, v.cantidad, v.unidad, v.precio, v.cantidad > 0
  FROM (VALUES
    ('Eje sinfín para reductor', 'Transmisión', 'Acero AISI 4140, mecanizado y chavetero', 2, 'piezas', 720),
    ('Acero AISI 4140 barra Ø70', 'Aceros', 'Barra para fabricación de ejes', 12, 'metros', 95),
    ('Engranes rectos módulo 2', 'Transmisión', 'Dentado recto, 40 dientes', 6, 'piezas', 180)
  ) AS v(producto, categoria, descripcion, cantidad, unidad, precio)
  JOIN perfiles p ON p.correo = 'taller1@demo.com'
  JOIN talleres t ON t.perfil_id = p.id
ON CONFLICT (taller_id, producto) DO NOTHING;

-- ------------------------------------------------------------
-- 3. Ruta publicada del transportista (la capacidad sale de su perfil)
-- ------------------------------------------------------------
DO $$
DECLARE
  v_perfil UUID;
BEGIN
  SELECT id INTO v_perfil FROM perfiles WHERE correo = 'transporte1@demo.com';
  IF v_perfil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fletes_retorno WHERE perfil_id = v_perfil) THEN
    PERFORM publicar_ruta_transportista(
      v_perfil, '', 'Plataforma', 'Caracas', 'Valencia',
      10.4806, -66.9036, 10.1622, -67.9972,
      now() + INTERVAL '3 hours',
      30, 2.5, 2.5
    );
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- 4. Solicitud de ejemplo: la planta pide un eje; el taller aún no responde.
-- ------------------------------------------------------------
DO $$
DECLARE
  v_planta UUID; v_taller UUID; v_inv UUID; d JSONB;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM solicitudes_cotizacion s JOIN ordenes_criticas o ON o.id = s.orden_id
     WHERE o.descripcion_falla = 'Se fracturó el eje sinfín del reductor de la línea 3. Pido eje nuevo.'
  ) THEN
    SELECT p.id INTO v_planta FROM plantas p JOIN perfiles pf ON pf.id = p.perfil_id WHERE pf.correo = 'planta1@demo.com';
    SELECT t.id INTO v_taller FROM talleres t JOIN perfiles pf ON pf.id = t.perfil_id WHERE pf.correo = 'taller1@demo.com';
    SELECT i.id INTO v_inv FROM inventario_talleres i WHERE i.taller_id = v_taller AND i.producto = 'Eje sinfín para reductor';
    IF v_planta IS NOT NULL AND v_taller IS NOT NULL AND v_inv IS NOT NULL THEN
      d := crear_solicitud_presupuesto(v_planta, v_taller, v_inv,
        'Se fracturó el eje sinfín del reductor de la línea 3. Pido eje nuevo.', 'stock', 'express', 'critica', 18,
        10.1622, -67.9972, 'Zona Industrial de Valencia, Carabobo');
    END IF;
  END IF;
END;
$$;

COMMIT;

-- Resumen de lo que quedó cargado
SELECT 'cuentas' AS dato, count(*) AS n FROM perfiles WHERE correo LIKE '%@demo.com'
UNION ALL SELECT 'inventario', count(*) FROM inventario_talleres
UNION ALL SELECT 'rutas', count(*) FROM fletes_retorno WHERE perfil_id IS NOT NULL
UNION ALL SELECT 'solicitudes', count(*) FROM solicitudes_cotizacion;
