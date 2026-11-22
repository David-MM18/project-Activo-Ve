-- ============================================================
-- Activo VE - Datos de demostración: tres cuentas y una sola orden que las relaciona.
--
--   Comprador    planta1@demo.com       Alimentos del Centro C.A.
--   Vendedor     taller1@demo.com       Metalmecánica Castillito C.A.
--   Conductor    transporte1@demo.com   Juan Pérez (Chevrolet NPR 2020)
--   Contraseña de las tres: demo1234
--
-- La orden: la planta pide un eje de repuesto; el taller ofrece el acero con instalación
-- de un contratista; la planta paga (repuesto + instalación + recargo + envío + IVA);
-- el conductor lo lleva y el envío queda en camino con el QR de entrega.
--
-- Requiere las migraciones hasta 20261134. Para empezar desde cero, ejecutar antes
-- scripts/limpiar_datos.sql. Es idempotente: si ya existe, no duplica nada.
--
-- Ejecutar:
--   supabase db query --file supabase/scripts/datos_simulados.sql --remote --yes
-- ============================================================

BEGIN;

-- 1. Cuentas (registrar_perfil cifra la contraseña)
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

-- 2. Inventario del taller
INSERT INTO public.inventario_talleres
  (taller_id, producto, categoria, descripcion, cantidad, unidad, precio_usd, disponible)
SELECT t.id, v.producto, v.categoria, v.descripcion, v.cantidad, v.unidad, v.precio, v.cantidad > 0
  FROM (VALUES
    ('Acero AISI 4140 barra Ø70', 'Aceros', 'Barra para fabricación de ejes', 12, 'metros', 95),
    ('Eje sinfín para reductor', 'Transmisión', 'Acero AISI 4140, mecanizado y chavetero', 2, 'piezas', 720),
    ('Engranes rectos módulo 2', 'Transmisión', 'Dentado recto, 40 dientes', 6, 'piezas', 180)
  ) AS v(producto, categoria, descripcion, cantidad, unidad, precio)
  JOIN perfiles p ON p.correo = 'taller1@demo.com'
  JOIN talleres t ON t.perfil_id = p.id
ON CONFLICT (taller_id, producto) DO NOTHING;

-- 3. Ruta publicada del transportista (la capacidad sale de su perfil)
DO $$
DECLARE
  v_perfil UUID;
BEGIN
  SELECT id INTO v_perfil FROM perfiles WHERE correo = 'transporte1@demo.com';
  IF v_perfil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fletes_retorno WHERE perfil_id = v_perfil) THEN
    PERFORM publicar_ruta_transportista(
      v_perfil, '', 'Plataforma', 'Caracas', 'Valencia',
      10.4806, -66.9036, 10.1622, -67.9972,
      now() + INTERVAL '3 hours', 30, 2.5, 2.5
    );
  END IF;
  UPDATE fletes_retorno SET estado = 'en_ruta', espacio_disponible_pct = 60 WHERE perfil_id = v_perfil;
END;
$$;

-- 4. La orden: pedido, presupuesto con instalación, pago y envío en camino
DO $$
DECLARE
  v_planta UUID; v_taller UUID; v_inv UUID; v_flete UUID;
  d JSONB; v_sol UUID; v_cobro JSONB;
  v_marca TEXT := 'Acero AISI 4140 para fabricar un eje de repuesto, 5 metros.';
BEGIN
  IF EXISTS (
    SELECT 1 FROM solicitudes_cotizacion s JOIN ordenes_criticas o ON o.id = s.orden_id
     WHERE o.descripcion_falla = v_marca
  ) THEN
    RETURN;
  END IF;

  SELECT p.id INTO v_planta FROM plantas p JOIN perfiles pf ON pf.id = p.perfil_id WHERE pf.correo = 'planta1@demo.com';
  SELECT t.id INTO v_taller FROM talleres t JOIN perfiles pf ON pf.id = t.perfil_id WHERE pf.correo = 'taller1@demo.com';
  SELECT i.id INTO v_inv FROM inventario_talleres i WHERE i.taller_id = v_taller AND i.producto = 'Acero AISI 4140 barra Ø70';
  SELECT f.id INTO v_flete FROM fletes_retorno f JOIN perfiles pf ON pf.id = f.perfil_id WHERE pf.correo = 'transporte1@demo.com';
  IF v_planta IS NULL OR v_taller IS NULL OR v_inv IS NULL OR v_flete IS NULL THEN
    RETURN;
  END IF;

  d := crear_solicitud_presupuesto(v_planta, v_taller, v_inv, v_marca,
    'stock', 'express', 'alta', 24, 10.1622, -67.9972, 'Zona Industrial de Valencia, Carabobo');
  v_sol := (d->>'solicitud_id')::UUID;

  -- El taller responde con precio, plazo e instalación con un contratista.
  UPDATE solicitudes_cotizacion
     SET estado = 'presupuesto_enviado', precio_ofertado_usd = 450, plazo_ofertado_hrs = 4,
         instalacion_ofrecida = true, precio_instalacion_usd = NULL,
         contratista_nombre = 'Montajes Industriales Carabobo',
         contratista_especialidad = 'reductores y ejes',
         instalacion_solicitada = true
   WHERE id = v_sol;
  INSERT INTO mensajes_chat (solicitud_id, remitente_rol, remitente_nombre, contenido) VALUES
    (v_sol, 'vendedor', 'Metalmecánica Castillito C.A.',
     'Presupuesto: $450 USD · 4 horas. Ofrezco instalación con Montajes Industriales Carabobo; si la incluyes, se suma el recargo del producto.'),
    (v_sol, 'planta', 'Alimentos del Centro C.A.',
     '¿El acero sale hoy? Necesitamos la instalación antes del viernes.');

  -- La planta paga; después se acepta y el envío sale con el transportista del cobro.
  v_cobro := preparar_pago(v_sol);
  PERFORM pagar_cobro((v_cobro->>'cobro_id')::UUID);
  PERFORM aceptar_presupuesto_y_crear_envio(v_sol, v_flete, '[]'::JSONB, 13.2, 22);

  -- Mensaje del taller después de aceptar: queda sin leer para la planta.
  INSERT INTO mensajes_chat (solicitud_id, remitente_rol, remitente_nombre, contenido) VALUES
    (v_sol, 'vendedor', 'Metalmecánica Castillito C.A.',
     'Acero cortado y listo. Juan Pérez ya va en camino a recogerlo; te envío el QR de entrega cuando llegue.');
END;
$$;

COMMIT;

-- Resumen
SELECT 'cuentas' AS dato, count(*) AS n FROM perfiles
UNION ALL SELECT 'inventario', count(*) FROM inventario_talleres
UNION ALL SELECT 'rutas', count(*) FROM fletes_retorno
UNION ALL SELECT 'ordenes', count(*) FROM ordenes_criticas
UNION ALL SELECT 'envios en camino', count(*) FROM envios WHERE estado = 'en_camino'
UNION ALL SELECT 'cobros pagados', count(*) FROM cobros WHERE estado = 'pagado';
