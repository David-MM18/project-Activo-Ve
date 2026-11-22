-- ============================================================
-- Activo VE - Datos simulados para demostración.
--
-- Crea cuentas de acceso sencillo, inventario, rutas de transporte
-- y solicitudes de ejemplo en distintos estados (solicitada, con presupuesto,
-- con instalación y aceptada con envío y cobro).
--
-- Contraseña de TODAS las cuentas de esta demo: demo1234
--
-- Es idempotente: si se ejecuta de nuevo, no duplica cuentas ni datos.
-- Requiere las migraciones hasta 20261130 aplicadas.
--
-- Ejecutar:
--   supabase db query --file supabase/scripts/datos_simulados.sql --remote --yes
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Cuentas (se crean con registrar_perfil: la contraseña queda cifrada)
-- ------------------------------------------------------------
DO $$
DECLARE
  c JSONB;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements('[
    {"rol":"comprador","nombre":"Alimentos del Centro C.A.","correo":"planta1@demo.com","doc":"J-40000011-1","tel":"+58 241 555 0101","lat":10.1622,"lng":-67.9972,"dir":"Zona Industrial de Valencia, Carabobo","datos":{}},
    {"rol":"comprador","nombre":"Envases Carabobo C.A.","correo":"planta2@demo.com","doc":"J-40000012-1","tel":"+58 241 555 0102","lat":10.1480,"lng":-68.0010,"dir":"Zona Industrial Norte, Valencia","datos":{}},
    {"rol":"vendedor","nombre":"Metalmecánica Castillito C.A.","correo":"taller1@demo.com","doc":"J-50000011-1","tel":"+58 241 555 0201","lat":10.1931,"lng":-67.9781,"dir":"ZI Castillito, Valencia","datos":{"procesos":"torno, fresado, reductores","materiales":"acero AISI 4140, acero 1045","tiempo_fabricacion_hrs":"18","tarifa_estimada_usd":"950"}},
    {"rol":"vendedor","nombre":"Mecanizados Los Guayos C.A.","correo":"taller2@demo.com","doc":"J-50000012-1","tel":"+58 241 555 0202","lat":10.1827,"lng":-67.9385,"dir":"Los Guayos, Valencia","datos":{"procesos":"torno, mandrinado, soldadura","materiales":"acero AISI 4140, hierro fundido","tiempo_fabricacion_hrs":"24","tarifa_estimada_usd":"1100"}},
    {"rol":"vendedor","nombre":"Rodamientos y Ejes Valencia C.A.","correo":"taller3@demo.com","doc":"J-50000013-1","tel":"+58 241 555 0203","lat":10.2228,"lng":-67.9634,"dir":"ZI Municipal Norte, Valencia","datos":{"procesos":"fresado, rectificado","materiales":"acero inoxidable, bronce","tiempo_fabricacion_hrs":"16","tarifa_estimada_usd":"1250"}},
    {"rol":"transportista","nombre":"Juan Pérez","correo":"transporte1@demo.com","doc":"V-12000001","tel":"+58 414 555 0301","lat":10.4806,"lng":-66.9036,"dir":"Caracas","datos":{"vehiculo":"Chevrolet NPR 2020","placa":"AB123CD","carroceria":"Plataforma","carga_maxima_kg":4800,"tipos_carga":"acero, repuestos, maquinaria","restricciones":"sin materiales peligrosos","zona":"Caracas – Valencia"}},
    {"rol":"transportista","nombre":"María Rivas","correo":"transporte2@demo.com","doc":"V-13000002","tel":"+58 414 555 0302","lat":10.4731,"lng":-68.0125,"dir":"Puerto Cabello","datos":{"vehiculo":"Hino 300 2019","placa":"AE456FG","carroceria":"Furgón","carga_maxima_kg":3000,"tipos_carga":"repuestos, electrodomésticos","restricciones":"","zona":"Puerto Cabello – Valencia"}},
    {"rol":"transportista","nombre":"Carlos Díaz","correo":"transporte3@demo.com","doc":"V-14000003","tel":"+58 414 555 0303","lat":10.1622,"lng":-67.9972,"dir":"Valencia","datos":{"vehiculo":"Ford Cargo 2017","placa":"AH789JK","carroceria":"Estacas","carga_maxima_kg":6000,"tipos_carga":"acero, carga general","restricciones":"","zona":"Valencia – Caracas"}}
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
-- 2. Inventario de los talleres de demo
-- ------------------------------------------------------------
INSERT INTO public.inventario_talleres
  (taller_id, producto, categoria, descripcion, cantidad, unidad, precio_usd, disponible)
SELECT t.id, v.producto, v.categoria, v.descripcion, v.cantidad, v.unidad, v.precio, v.cantidad > 0
  FROM (VALUES
    ('taller1@demo.com', 'Eje sinfín para reductor', 'Transmisión', 'Acero AISI 4140, mecanizado y chavetero', 2, 'piezas', 720),
    ('taller1@demo.com', 'Acero AISI 4140 barra Ø70', 'Aceros', 'Barra para fabricación de ejes', 12, 'metros', 95),
    ('taller1@demo.com', 'Engranes rectos módulo 2', 'Transmisión', 'Dentado recto, 40 dientes', 6, 'piezas', 180),
    ('taller2@demo.com', 'Eje sinfín para reductor', 'Transmisión', 'Pieza compatible, confirmar medidas', 1, 'piezas', 680),
    ('taller2@demo.com', 'Acero AISI 4140 barra Ø70', 'Aceros', 'Material para torno y mecanizado', 5, 'metros', 90),
    ('taller2@demo.com', 'Bocina de bronce SAE 64', 'Bronce', 'Bocina para prensas, a medida', 3, 'piezas', 210),
    ('taller3@demo.com', 'Rodamientos SKF 6310', 'Rodamientos', 'Rodamiento sellado 2RS', 24, 'piezas', 18),
    ('taller3@demo.com', 'Rodamientos SKF 6210', 'Rodamientos', 'Rodamiento sellado 2RS', 10, 'piezas', 14),
    ('taller3@demo.com', 'Eje de acero inoxidable 1 pulgada', 'Ejes', 'Acero inoxidable 304, pulido', 8, 'pulgadas', 42)
  ) AS v(correo, producto, categoria, descripcion, cantidad, unidad, precio)
  JOIN perfiles p ON p.correo = v.correo
  JOIN talleres t ON t.perfil_id = p.id
ON CONFLICT (taller_id, producto) DO NOTHING;

-- ------------------------------------------------------------
-- 3. Rutas de transporte publicadas (capacidad tomada del perfil del vehículo)
-- ------------------------------------------------------------
DO $$
DECLARE
  r JSONB;
  v_perfil UUID;
BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements('[
    {"correo":"transporte1@demo.com","origen":"Caracas","destino":"Valencia","olat":10.4806,"olng":-66.9036,"dlat":10.1622,"dlng":-67.9972,"horas":3,"tarifa":30,"ida":2.5,"vuelta":2.5,"tipo":"Plataforma"},
    {"correo":"transporte2@demo.com","origen":"Puerto Cabello","destino":"Valencia","olat":10.4731,"olng":-68.0125,"dlat":10.1622,"dlng":-67.9972,"horas":5,"tarifa":22,"ida":1.5,"vuelta":1.5,"tipo":"Furgón"},
    {"correo":"transporte3@demo.com","origen":"Valencia","destino":"Caracas","olat":10.1622,"olng":-67.9972,"dlat":10.4806,"dlng":-66.9036,"horas":8,"tarifa":35,"ida":2.5,"vuelta":2.5,"tipo":"Estacas"}
  ]'::jsonb) LOOP
    SELECT id INTO v_perfil FROM perfiles WHERE correo = r->>'correo';
    IF NOT EXISTS (SELECT 1 FROM fletes_retorno WHERE perfil_id = v_perfil) THEN
      PERFORM publicar_ruta_transportista(
        v_perfil, '', r->>'tipo', r->>'origen', r->>'destino',
        (r->>'olat')::NUMERIC, (r->>'olng')::NUMERIC, (r->>'dlat')::NUMERIC, (r->>'dlng')::NUMERIC,
        now() + ((r->>'horas') || ' hours')::INTERVAL,
        (r->>'tarifa')::NUMERIC, (r->>'ida')::NUMERIC, (r->>'vuelta')::NUMERIC
      );
    END IF;
  END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 4. Solicitudes de ejemplo
-- ------------------------------------------------------------
-- 4a. Solicitud nueva: la planta 1 pide un eje; el taller 1 aún no responde.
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
    d := crear_solicitud_presupuesto(v_planta, v_taller, v_inv,
      'Se fracturó el eje sinfín del reductor de la línea 3. Pido eje nuevo.', 'stock', 'express', 'critica', 18,
      10.1622, -67.9972, 'Zona Industrial de Valencia, Carabobo');
  END IF;
END;
$$;

-- 4b. Presupuesto con instalación: la planta 2 pide rodamientos; el taller 3 responde con contratista.
DO $$
DECLARE
  v_planta UUID; v_taller UUID; v_inv UUID; d JSONB; v_sol UUID;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM solicitudes_cotizacion s JOIN ordenes_criticas o ON o.id = s.orden_id
     WHERE o.descripcion_falla = 'Rodamientos para la prensa de la línea de envasado, 6 unidades.'
  ) THEN
    SELECT p.id INTO v_planta FROM plantas p JOIN perfiles pf ON pf.id = p.perfil_id WHERE pf.correo = 'planta2@demo.com';
    SELECT t.id INTO v_taller FROM talleres t JOIN perfiles pf ON pf.id = t.perfil_id WHERE pf.correo = 'taller3@demo.com';
    SELECT i.id INTO v_inv FROM inventario_talleres i WHERE i.taller_id = v_taller AND i.producto = 'Rodamientos SKF 6310';
    d := crear_solicitud_presupuesto(v_planta, v_taller, v_inv,
      'Rodamientos para la prensa de la línea de envasado, 6 unidades.', 'stock', 'tiempo', 'alta', 24,
      10.1480, -68.0010, 'Zona Industrial Norte, Valencia');
    v_sol := (d->>'solicitud_id')::UUID;
    UPDATE solicitudes_cotizacion
       SET estado = 'presupuesto_enviado', precio_ofertado_usd = 135, plazo_ofertado_hrs = 6,
           instalacion_ofrecida = true, precio_instalacion_usd = 120,
           contratista_nombre = 'Montajes Industriales Carabobo', contratista_especialidad = 'montaje de rodamientos y prensas'
     WHERE id = v_sol;
    INSERT INTO mensajes_chat (solicitud_id, remitente_rol, remitente_nombre, contenido)
    VALUES (v_sol, 'vendedor', 'Rodamientos y Ejes Valencia C.A.',
      'Presupuesto: $135 USD · 6 horas. Incluye instalación con Montajes Industriales Carabobo por $120 USD (la plataforma suma un recargo).');
  END IF;
END;
$$;

-- 4c. Envío aceptado: la planta 2 compra acero al taller 2; lo transporta la unidad de Juan Pérez.
DO $$
DECLARE
  v_planta UUID; v_taller UUID; v_inv UUID; v_flete UUID; d JSONB; v_sol UUID;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM solicitudes_cotizacion s JOIN ordenes_criticas o ON o.id = s.orden_id
     WHERE o.descripcion_falla = 'Acero AISI 4140 para fabricar un eje de repuesto, 5 metros.'
  ) THEN
    SELECT p.id INTO v_planta FROM plantas p JOIN perfiles pf ON pf.id = p.perfil_id WHERE pf.correo = 'planta2@demo.com';
    SELECT t.id INTO v_taller FROM talleres t JOIN perfiles pf ON pf.id = t.perfil_id WHERE pf.correo = 'taller2@demo.com';
    SELECT i.id INTO v_inv FROM inventario_talleres i WHERE i.taller_id = v_taller AND i.producto = 'Acero AISI 4140 barra Ø70';
    SELECT f.id INTO v_flete FROM fletes_retorno f JOIN perfiles pf ON pf.id = f.perfil_id WHERE pf.correo = 'transporte1@demo.com' AND f.estado = 'en_ruta' LIMIT 1;
    IF v_flete IS NOT NULL THEN
      d := crear_solicitud_presupuesto(v_planta, v_taller, v_inv,
        'Acero AISI 4140 para fabricar un eje de repuesto, 5 metros.', 'stock', 'express', 'alta', 24,
        10.1480, -68.0010, 'Zona Industrial Norte, Valencia');
      v_sol := (d->>'solicitud_id')::UUID;
      UPDATE solicitudes_cotizacion SET estado = 'presupuesto_enviado', precio_ofertado_usd = 450, plazo_ofertado_hrs = 4 WHERE id = v_sol;
      -- Ruta vacía: la app calcula la ruta por carretera con OSRM al abrir el envío.
      PERFORM aceptar_presupuesto_y_crear_envio(v_sol, v_flete, '[]'::JSONB, 13.2, 22);
    END IF;
  END IF;
END;
$$;

COMMIT;

-- Resumen de lo que quedó cargado
SELECT 'cuentas' AS dato, count(*) FROM perfiles WHERE correo LIKE '%@demo.com'
UNION ALL SELECT 'inventario', count(*) FROM inventario_talleres
UNION ALL SELECT 'rutas', count(*) FROM fletes_retorno WHERE perfil_id IS NOT NULL
UNION ALL SELECT 'solicitudes', count(*) FROM solicitudes_cotizacion
UNION ALL SELECT 'envios', count(*) FROM envios;
