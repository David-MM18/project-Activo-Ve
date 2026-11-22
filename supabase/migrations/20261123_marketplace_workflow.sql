-- Flujo beta real: planta -> vendedor -> transporte -> tracking.
-- Additivo e idempotente para proyectos ya creados con las migraciones 20261121.

BEGIN;

CREATE TABLE IF NOT EXISTS public.plantas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  rif TEXT UNIQUE,
  direccion TEXT NOT NULL,
  latitud NUMERIC,
  longitud NUMERIC,
  correo_contacto TEXT,
  telegram_chat_id TEXT,
  activa BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT plantas_coordenadas_validas CHECK (
    (latitud IS NULL AND longitud IS NULL)
    OR (latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)
  )
);

ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS latitud NUMERIC,
  ADD COLUMN IF NOT EXISTS longitud NUMERIC,
  ADD COLUMN IF NOT EXISTS correo_contacto TEXT,
  ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;

ALTER TABLE public.fletes_retorno
  ADD COLUMN IF NOT EXISTS salida_estimada TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS origen_nombre TEXT,
  ADD COLUMN IF NOT EXISTS destino_nombre TEXT,
  ADD COLUMN IF NOT EXISTS origen_latitud NUMERIC,
  ADD COLUMN IF NOT EXISTS origen_longitud NUMERIC,
  ADD COLUMN IF NOT EXISTS destino_latitud NUMERIC,
  ADD COLUMN IF NOT EXISTS destino_longitud NUMERIC,
  ADD COLUMN IF NOT EXISTS carga_maxima_kg NUMERIC,
  ADD COLUMN IF NOT EXISTS carga_actual_kg NUMERIC,
  ADD COLUMN IF NOT EXISTS carga_disponible_kg NUMERIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fletes_peso_disponible_valido') THEN
    ALTER TABLE public.fletes_retorno
      ADD CONSTRAINT fletes_peso_disponible_valido
      CHECK (
        (carga_maxima_kg IS NULL OR carga_maxima_kg > 0)
        AND (carga_actual_kg IS NULL OR carga_actual_kg >= 0)
        AND (carga_disponible_kg IS NULL OR carga_disponible_kg >= 0)
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fletes_coordenadas_validas') THEN
    ALTER TABLE public.fletes_retorno
      ADD CONSTRAINT fletes_coordenadas_validas
      CHECK (
        (origen_latitud IS NULL AND origen_longitud IS NULL)
        OR (origen_latitud BETWEEN -90 AND 90 AND origen_longitud BETWEEN -180 AND 180)
      )
      NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fletes_destino_coordenadas_validas') THEN
    ALTER TABLE public.fletes_retorno
      ADD CONSTRAINT fletes_destino_coordenadas_validas
      CHECK (
        (destino_latitud IS NULL AND destino_longitud IS NULL)
        OR (destino_latitud BETWEEN -90 AND 90 AND destino_longitud BETWEEN -180 AND 180)
      )
      NOT VALID;
  END IF;
END;
$$;

ALTER TABLE public.ordenes_criticas
  ADD COLUMN IF NOT EXISTS planta_id UUID REFERENCES public.plantas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tipo_solicitud TEXT NOT NULL DEFAULT 'Repuesto',
  ADD COLUMN IF NOT EXISTS severidad TEXT NOT NULL DEFAULT 'alta',
  ADD COLUMN IF NOT EXISTS urgencia TEXT NOT NULL DEFAULT 'express',
  ADD COLUMN IF NOT EXISTS plazo_maximo_hrs NUMERIC NOT NULL DEFAULT 48,
  ADD COLUMN IF NOT EXISTS planta_latitud NUMERIC,
  ADD COLUMN IF NOT EXISTS planta_longitud NUMERIC;

CREATE TABLE IF NOT EXISTS public.inventario_talleres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  taller_id UUID NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  producto TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  cantidad NUMERIC NOT NULL DEFAULT 0,
  unidad TEXT NOT NULL DEFAULT 'und.',
  precio_usd NUMERIC NOT NULL DEFAULT 0,
  disponible BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT inventario_cantidad_no_negativa CHECK (cantidad >= 0),
  CONSTRAINT inventario_precio_no_negativo CHECK (precio_usd >= 0),
  CONSTRAINT inventario_taller_producto_key UNIQUE (taller_id, producto)
);

CREATE TABLE IF NOT EXISTS public.solicitudes_cotizacion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_id UUID NOT NULL REFERENCES public.ordenes_criticas(id) ON DELETE CASCADE,
  taller_id UUID NOT NULL REFERENCES public.talleres(id) ON DELETE RESTRICT,
  inventario_id UUID REFERENCES public.inventario_talleres(id) ON DELETE SET NULL,
  estado TEXT NOT NULL DEFAULT 'solicitada',
  tipo_proveedor TEXT NOT NULL CHECK (tipo_proveedor IN ('stock', 'fabricacion')),
  producto_solicitado TEXT NOT NULL,
  mensaje_inicial TEXT NOT NULL,
  precio_ofertado_usd NUMERIC,
  plazo_ofertado_hrs NUMERIC,
  canal_preferido TEXT NOT NULL DEFAULT 'in_app',
  aviso_estado TEXT NOT NULL DEFAULT 'pendiente_configuracion',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT solicitud_estado_valido CHECK (
    estado IN ('solicitada', 'presupuesto_enviado', 'aceptada', 'rechazada', 'cancelada')
  ),
  CONSTRAINT solicitud_precio_no_negativo CHECK (
    precio_ofertado_usd IS NULL OR precio_ofertado_usd >= 0
  ),
  CONSTRAINT solicitud_plazo_positivo CHECK (
    plazo_ofertado_hrs IS NULL OR plazo_ofertado_hrs > 0
  )
);

ALTER TABLE public.solicitudes_cotizacion
  ADD COLUMN IF NOT EXISTS inventario_id UUID REFERENCES public.inventario_talleres(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.mensajes_chat (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id UUID NOT NULL REFERENCES public.solicitudes_cotizacion(id) ON DELETE CASCADE,
  remitente_rol TEXT NOT NULL CHECK (remitente_rol IN ('planta', 'vendedor', 'sistema')),
  remitente_nombre TEXT NOT NULL,
  contenido TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notificaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitud_id UUID NOT NULL REFERENCES public.solicitudes_cotizacion(id) ON DELETE CASCADE,
  destinatario_rol TEXT NOT NULL CHECK (destinatario_rol IN ('planta', 'vendedor', 'transportista')),
  canal TEXT NOT NULL CHECK (canal IN ('in_app', 'email', 'telegram')),
  destino TEXT,
  asunto TEXT NOT NULL,
  contenido TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente_configuracion'
    CHECK (estado IN ('pendiente_configuracion', 'pendiente', 'enviada', 'fallida')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  enviada_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.envios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_id UUID NOT NULL REFERENCES public.ordenes_criticas(id) ON DELETE CASCADE,
  solicitud_id UUID REFERENCES public.solicitudes_cotizacion(id) ON DELETE SET NULL,
  flete_id UUID REFERENCES public.fletes_retorno(id) ON DELETE SET NULL,
  origen_nombre TEXT NOT NULL,
  destino_nombre TEXT NOT NULL,
  origen_latitud NUMERIC NOT NULL,
  origen_longitud NUMERIC NOT NULL,
  destino_latitud NUMERIC NOT NULL,
  destino_longitud NUMERIC NOT NULL,
  ruta_geojson JSONB,
  distancia_km NUMERIC,
  duracion_minutos NUMERIC,
  estado TEXT NOT NULL DEFAULT 'preparando'
    CHECK (estado IN ('preparando', 'en_camino', 'entregado', 'cancelado')),
  posicion_latitud NUMERIC,
  posicion_longitud NUMERIC,
  simulacion_inicio TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventario_producto ON public.inventario_talleres (disponible, producto);
CREATE INDEX IF NOT EXISTS idx_solicitudes_orden ON public.solicitudes_cotizacion (orden_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_solicitudes_taller ON public.solicitudes_cotizacion (taller_id, estado, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mensajes_solicitud ON public.mensajes_chat (solicitud_id, created_at);
CREATE INDEX IF NOT EXISTS idx_envios_orden ON public.envios (orden_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fletes_salida ON public.fletes_retorno (salida_estimada);

CREATE OR REPLACE FUNCTION public.crear_solicitud_presupuesto(
  p_planta_id UUID,
  p_taller_id UUID,
  p_inventario_id UUID,
  p_descripcion TEXT,
  p_tipo_proveedor TEXT,
  p_urgencia TEXT,
  p_severidad TEXT,
  p_plazo_maximo_hrs NUMERIC,
  p_planta_latitud NUMERIC,
  p_planta_longitud NUMERIC,
  p_ubicacion_planta TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orden_id UUID := gen_random_uuid();
  v_solicitud_id UUID := gen_random_uuid();
  v_codigo TEXT;
  v_planta public.plantas;
  v_taller public.talleres;
  v_correo TEXT;
  v_aviso_estado TEXT;
BEGIN
  IF length(trim(COALESCE(p_descripcion, ''))) < 5 THEN
    RAISE EXCEPTION 'Describe el repuesto o la falla con al menos 5 caracteres'
      USING ERRCODE = '22023';
  END IF;
  IF p_tipo_proveedor NOT IN ('stock', 'fabricacion') THEN
    RAISE EXCEPTION 'Tipo de proveedor inválido' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_planta FROM public.plantas WHERE id = p_planta_id AND activa = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No encontramos la planta activa' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_taller FROM public.talleres WHERE id = p_taller_id AND disponible = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El proveedor ya no está disponible' USING ERRCODE = '23514';
  END IF;

  v_codigo := 'ORD-' || to_char(now(), 'YYMMDD') || '-' ||
    upper(substr(replace(v_orden_id::text, '-', ''), 1, 6));
  v_correo := v_taller.correo_contacto;
  v_aviso_estado := CASE
    WHEN v_correo IS NULL OR v_correo LIKE '%@example.test'
      THEN 'pendiente_configuracion'
    ELSE 'pendiente'
  END;

  INSERT INTO public.ordenes_criticas (
    id, codigo_orden, planta_id, planta_nombre, ubicacion_planta,
    planta_latitud, planta_longitud, descripcion_falla, tipo_solicitud,
    severidad, urgencia, plazo_maximo_hrs, costo_parada_hora_usd,
    horas_parada_evitadas, estado, created_at
  ) VALUES (
    v_orden_id, v_codigo, v_planta.id, v_planta.nombre,
    COALESCE(NULLIF(trim(p_ubicacion_planta), ''), v_planta.direccion),
    COALESCE(p_planta_latitud, v_planta.latitud),
    COALESCE(p_planta_longitud, v_planta.longitud),
    trim(p_descripcion), 'Repuesto',
    COALESCE(NULLIF(p_severidad, ''), 'alta'),
    COALESCE(NULLIF(p_urgencia, ''), 'express'),
    GREATEST(COALESCE(p_plazo_maximo_hrs, 48), 1),
    1500, GREATEST(COALESCE(p_plazo_maximo_hrs, 48), 1), 'abierta', now()
  );

  INSERT INTO public.solicitudes_cotizacion (
    id, orden_id, taller_id, inventario_id, estado, tipo_proveedor,
    producto_solicitado, mensaje_inicial, canal_preferido, aviso_estado
  ) VALUES (
    v_solicitud_id, v_orden_id, v_taller.id, p_inventario_id, 'solicitada', p_tipo_proveedor,
    trim(p_descripcion),
    'La planta solicita disponibilidad y presupuesto para: ' || trim(p_descripcion),
    CASE WHEN v_correo IS NULL THEN 'in_app' ELSE 'email' END,
    v_aviso_estado
  );

  INSERT INTO public.mensajes_chat (solicitud_id, remitente_rol, remitente_nombre, contenido)
  VALUES (
    v_solicitud_id, 'planta', v_planta.nombre,
    'Hola, solicito disponibilidad y presupuesto para: ' || trim(p_descripcion)
  );

  INSERT INTO public.notificaciones (
    solicitud_id, destinatario_rol, canal, destino, asunto, contenido, estado
  ) VALUES (
    v_solicitud_id, 'vendedor', 'in_app', v_taller.id::text,
    'Nueva solicitud de presupuesto',
    v_planta.nombre || ' solicita presupuesto para: ' || trim(p_descripcion),
    'pendiente'
  );

  IF v_correo IS NOT NULL THEN
    INSERT INTO public.notificaciones (
      solicitud_id, destinatario_rol, canal, destino, asunto, contenido, estado
    ) VALUES (
      v_solicitud_id, 'vendedor', 'email', v_correo,
      'Nueva solicitud de presupuesto · ' || v_codigo,
      v_planta.nombre || ' solicita presupuesto para: ' || trim(p_descripcion),
      v_aviso_estado
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'orden_id', v_orden_id,
    'codigo_orden', v_codigo,
    'solicitud_id', v_solicitud_id,
    'taller_id', v_taller.id,
    'taller_nombre', v_taller.nombre,
    'aviso_estado', v_aviso_estado
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.aceptar_presupuesto_y_crear_envio(
  p_solicitud_id UUID,
  p_flete_id UUID,
  p_ruta_geojson JSONB,
  p_distancia_km NUMERIC,
  p_duracion_minutos NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_solicitud public.solicitudes_cotizacion;
  v_orden public.ordenes_criticas;
  v_taller public.talleres;
  v_planta public.plantas;
  v_flete public.fletes_retorno;
  v_envio_id UUID := gen_random_uuid();
  v_envio public.envios;
BEGIN
  SELECT * INTO v_solicitud
    FROM public.solicitudes_cotizacion
   WHERE id = p_solicitud_id
   FOR UPDATE;
  IF NOT FOUND OR v_solicitud.estado <> 'presupuesto_enviado' THEN
    RAISE EXCEPTION 'La solicitud no tiene un presupuesto pendiente de aceptación'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_orden FROM public.ordenes_criticas WHERE id = v_solicitud.orden_id FOR UPDATE;
  SELECT * INTO v_taller FROM public.talleres WHERE id = v_solicitud.taller_id FOR UPDATE;
  SELECT * INTO v_planta FROM public.plantas WHERE id = v_orden.planta_id;
  SELECT * INTO v_flete FROM public.fletes_retorno
   WHERE id = p_flete_id AND estado = 'en_ruta' AND espacio_disponible_pct > 0
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay un transporte disponible para esta ruta'
      USING ERRCODE = '23514';
  END IF;
  IF v_taller.latitud IS NULL OR v_planta.latitud IS NULL OR p_ruta_geojson IS NULL
     OR jsonb_typeof(p_ruta_geojson) <> 'array' THEN
    RAISE EXCEPTION 'Faltan ubicaciones o geometría de ruta para iniciar el envío'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.solicitudes_cotizacion
     SET estado = 'aceptada', updated_at = now()
   WHERE id = p_solicitud_id;

  UPDATE public.ordenes_criticas
     SET taller_id = v_taller.id,
         flete_id = v_flete.id,
         estado = 'en_proceso'
   WHERE id = v_orden.id
   RETURNING * INTO v_orden;

  UPDATE public.fletes_retorno SET estado = 'reservado' WHERE id = v_flete.id;

  IF v_solicitud.inventario_id IS NOT NULL THEN
    UPDATE public.inventario_talleres
       SET cantidad = GREATEST(cantidad - 1, 0),
           disponible = (cantidad - 1) > 0,
           updated_at = now()
     WHERE id = v_solicitud.inventario_id AND cantidad > 0;
  END IF;

  INSERT INTO public.envios (
    id, orden_id, solicitud_id, flete_id,
    origen_nombre, destino_nombre,
    origen_latitud, origen_longitud, destino_latitud, destino_longitud,
    ruta_geojson, distancia_km, duracion_minutos, estado,
    posicion_latitud, posicion_longitud, simulacion_inicio
  ) VALUES (
    v_envio_id, v_orden.id, v_solicitud.id, v_flete.id,
    v_taller.nombre, v_planta.nombre,
    v_taller.latitud, v_taller.longitud, v_planta.latitud, v_planta.longitud,
    p_ruta_geojson, p_distancia_km, p_duracion_minutos, 'en_camino',
    v_taller.latitud, v_taller.longitud, now()
  )
  RETURNING * INTO v_envio;

  INSERT INTO public.mensajes_chat (solicitud_id, remitente_rol, remitente_nombre, contenido)
  VALUES (
    v_solicitud.id, 'sistema', 'Activo VE',
    'Presupuesto aceptado. Se inició el envío simulado ' || v_envio.id::text || '.'
  );

  INSERT INTO public.notificaciones (
    solicitud_id, destinatario_rol, canal, destino, asunto, contenido, estado
  ) VALUES (
    v_solicitud.id, 'transportista', 'in_app', v_flete.id::text,
    'Nuevo envío asignado',
    'Retira en ' || v_taller.nombre || ' y entrega en ' || v_planta.nombre || '.',
    'pendiente'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'orden_id', v_orden.id,
    'estado_orden', v_orden.estado,
    'envio_id', v_envio.id,
    'estado_envio', v_envio.estado,
    'flete_id', v_flete.id,
    'flete_codigo', v_flete.codigo_unidad
  );
END;
$$;

-- Demo roles: un punto aproximado para poder calcular una ruta reproducible.
INSERT INTO public.plantas (id, nombre, rif, direccion, latitud, longitud)
VALUES (
  'f0000000-0000-4000-8000-000000000001',
  'Alimentos del Centro C.A.',
  'J-00000000-1',
  'Zona Industrial de Valencia (punto demo aproximado)',
  10.1622,
  -67.9972
)
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  direccion = EXCLUDED.direccion,
  latitud = EXCLUDED.latitud,
  longitud = EXCLUDED.longitud;

UPDATE public.talleres
SET latitud = CASE id
      WHEN 'a0000000-0000-4000-8000-000000000001' THEN 10.1931
      WHEN 'a0000000-0000-4000-8000-000000000002' THEN 10.1827
      WHEN 'a0000000-0000-4000-8000-000000000003' THEN 10.2228
      ELSE latitud
    END,
    longitud = CASE id
      WHEN 'a0000000-0000-4000-8000-000000000001' THEN -67.9781
      WHEN 'a0000000-0000-4000-8000-000000000002' THEN -67.9385
      WHEN 'a0000000-0000-4000-8000-000000000003' THEN -67.9634
      ELSE longitud
    END,
    correo_contacto = CASE id
      WHEN 'a0000000-0000-4000-8000-000000000001' THEN COALESCE(correo_contacto, 'metalmecanica.demo@example.test')
      WHEN 'a0000000-0000-4000-8000-000000000002' THEN COALESCE(correo_contacto, 'losguayos.demo@example.test')
      WHEN 'a0000000-0000-4000-8000-000000000003' THEN COALESCE(correo_contacto, 'precision.demo@example.test')
      ELSE correo_contacto
    END
WHERE id IN (
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003'
);

UPDATE public.ordenes_criticas
SET planta_id = 'f0000000-0000-4000-8000-000000000001',
    planta_latitud = COALESCE(planta_latitud, 10.1622),
    planta_longitud = COALESCE(planta_longitud, -67.9972),
    severidad = CASE WHEN costo_parada_hora_usd >= 1000 THEN 'critica' ELSE severidad END
WHERE planta_nombre = 'Alimentos del Centro C.A.' AND planta_id IS NULL;

-- Stock sembrado en BD, relacionado a los mismos vendedores/talleres.
INSERT INTO public.inventario_talleres
  (taller_id, producto, descripcion, cantidad, unidad, precio_usd, disponible)
VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Eje sinfín para reductor', 'Acero AISI 4140, acabado de precisión, stock de demo', 1, 'und.', 720, true),
  ('a0000000-0000-4000-8000-000000000001', 'Acero AISI 4140 barra Ø70', 'Barra para fabricación de ejes', 8, 'm', 95, true),
  ('a0000000-0000-4000-8000-000000000002', 'Eje sinfín para reductor', 'Pieza compatible de inventario demo', 1, 'und.', 680, true),
  ('a0000000-0000-4000-8000-000000000002', 'Acero AISI 4140 barra Ø70', 'Material para torno y mecanizado', 5, 'm', 90, true),
  ('a0000000-0000-4000-8000-000000000003', 'Rodamientos SKF 6310', 'Rodamiento sellado, stock de demo', 24, 'und.', 18, true)
ON CONFLICT (taller_id, producto) DO UPDATE SET
  descripcion = EXCLUDED.descripcion,
  cantidad = EXCLUDED.cantidad,
  unidad = EXCLUDED.unidad,
  precio_usd = EXCLUDED.precio_usd,
  disponible = EXCLUDED.disponible,
  updated_at = now();

-- El reset del demo borra y vuelve a crear talleres; estos triggers restablecen
-- coordenadas y el inventario sembrado para que las pruebas sigan siendo repetibles.
CREATE OR REPLACE FUNCTION public.activo_completar_taller_demo()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id = 'a0000000-0000-4000-8000-000000000001' THEN
    NEW.latitud := COALESCE(NEW.latitud, 10.1931);
    NEW.longitud := COALESCE(NEW.longitud, -67.9781);
    NEW.correo_contacto := COALESCE(NEW.correo_contacto, 'metalmecanica.demo@example.test');
  ELSIF NEW.id = 'a0000000-0000-4000-8000-000000000002' THEN
    NEW.latitud := COALESCE(NEW.latitud, 10.1827);
    NEW.longitud := COALESCE(NEW.longitud, -67.9385);
    NEW.correo_contacto := COALESCE(NEW.correo_contacto, 'losguayos.demo@example.test');
  ELSIF NEW.id = 'a0000000-0000-4000-8000-000000000003' THEN
    NEW.latitud := COALESCE(NEW.latitud, 10.2228);
    NEW.longitud := COALESCE(NEW.longitud, -67.9634);
    NEW.correo_contacto := COALESCE(NEW.correo_contacto, 'precision.demo@example.test');
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.activo_sembrar_inventario_demo()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id = 'a0000000-0000-4000-8000-000000000001' THEN
    INSERT INTO public.inventario_talleres
      (taller_id, producto, descripcion, cantidad, unidad, precio_usd, disponible)
    VALUES
      (NEW.id, 'Eje sinfín para reductor', 'Stock de demostración; verificar medidas con el vendedor', 1, 'und.', 720, true),
      (NEW.id, 'Acero AISI 4140 barra Ø70', 'Barra para fabricación de ejes', 8, 'm', 95, true)
    ON CONFLICT (taller_id, producto) DO NOTHING;
  ELSIF NEW.id = 'a0000000-0000-4000-8000-000000000002' THEN
    INSERT INTO public.inventario_talleres
      (taller_id, producto, descripcion, cantidad, unidad, precio_usd, disponible)
    VALUES
      (NEW.id, 'Eje sinfín para reductor', 'Pieza compatible de demostración; confirmar especificación', 1, 'und.', 680, true),
      (NEW.id, 'Acero AISI 4140 barra Ø70', 'Material para torno y mecanizado', 5, 'm', 90, true)
    ON CONFLICT (taller_id, producto) DO NOTHING;
  ELSIF NEW.id = 'a0000000-0000-4000-8000-000000000003' THEN
    INSERT INTO public.inventario_talleres
      (taller_id, producto, descripcion, cantidad, unidad, precio_usd, disponible)
    VALUES
      (NEW.id, 'Rodamientos SKF 6310', 'Stock de demostración; verificar modelo', 24, 'und.', 18, true)
    ON CONFLICT (taller_id, producto) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_taller_demo_before_insert ON public.talleres;
CREATE TRIGGER activo_taller_demo_before_insert
BEFORE INSERT ON public.talleres
FOR EACH ROW EXECUTE FUNCTION public.activo_completar_taller_demo();

DROP TRIGGER IF EXISTS activo_taller_demo_after_insert ON public.talleres;
CREATE TRIGGER activo_taller_demo_after_insert
AFTER INSERT ON public.talleres
FOR EACH ROW EXECUTE FUNCTION public.activo_sembrar_inventario_demo();

CREATE OR REPLACE FUNCTION public.activo_relacionar_planta_demo()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.planta_nombre = 'Alimentos del Centro C.A.' THEN
    NEW.planta_id := COALESCE(NEW.planta_id, 'f0000000-0000-4000-8000-000000000001');
    NEW.planta_latitud := COALESCE(NEW.planta_latitud, 10.1622);
    NEW.planta_longitud := COALESCE(NEW.planta_longitud, -67.9972);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_orden_planta_demo_before_insert ON public.ordenes_criticas;
CREATE TRIGGER activo_orden_planta_demo_before_insert
BEFORE INSERT ON public.ordenes_criticas
FOR EACH ROW EXECUTE FUNCTION public.activo_relacionar_planta_demo();

-- La vista inicial fue creada antes de añadir las columnas de planta y prioridad.
-- Recrearla hace que PostgREST entregue también los nuevos campos y relaciones.
DROP VIEW IF EXISTS public.v_resumen_operacion;
DROP VIEW IF EXISTS public.v_ordenes_operativas;

CREATE VIEW public.v_ordenes_operativas
WITH (security_invoker = true)
AS
SELECT
  o.*,
  p.direccion AS planta_direccion,
  t.nombre AS taller_nombre,
  t.zona_industrial AS taller_zona,
  t.latitud AS taller_latitud,
  t.longitud AS taller_longitud,
  t.tiempo_fabricacion_hrs AS taller_tiempo_hrs,
  t.tarifa_estimada_usd AS taller_tarifa_usd,
  f.codigo_unidad AS flete_codigo,
  f.empresa_transporte AS flete_empresa,
  f.ruta_corredor AS flete_ruta,
  f.tarifa_base_usd AS flete_tarifa_base_usd,
  f.tarifa_hora_usd AS flete_tarifa_hora_usd,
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
    - COALESCE(f.eta_horas, 0)
    - COALESCE(t.tiempo_fabricacion_hrs, 0)
    - COALESCE(f.eta_retorno_horas, 0),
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
    + COALESCE(f.tarifa_hora_usd, 0)
      * (COALESCE(f.eta_horas, 0) + COALESCE(f.eta_retorno_horas, 0)),
    2
  ) AS costo_logistica_usd,
  ROUND(COALESCE(t.tarifa_estimada_usd, 0), 2) AS costo_fabricacion_usd,
  ROUND(
    (o.costo_parada_hora_usd * o.horas_parada_evitadas)
    - o.costo_parada_hora_usd * (
      COALESCE(f.eta_horas, 0)
      + COALESCE(t.tiempo_fabricacion_hrs, 0)
      + COALESCE(f.eta_retorno_horas, 0)
    )
    - COALESCE(f.tarifa_base_usd, 0)
    - COALESCE(f.tarifa_hora_usd, 0)
      * (COALESCE(f.eta_horas, 0) + COALESCE(f.eta_retorno_horas, 0))
    - COALESCE(t.tarifa_estimada_usd, 0),
    2
  ) AS impacto_neto_usd
FROM public.ordenes_criticas o
LEFT JOIN public.plantas p ON p.id = o.planta_id
LEFT JOIN public.talleres t ON t.id = o.taller_id
LEFT JOIN public.fletes_retorno f ON f.id = o.flete_id
LEFT JOIN public.galpones_pulmon g ON g.id = o.galpon_id
LEFT JOIN public.tecnicos_certificados tec ON tec.id = o.tecnico_id;

CREATE VIEW public.v_resumen_operacion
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

GRANT SELECT ON public.v_ordenes_operativas, public.v_resumen_operacion
TO anon, authenticated, service_role;

-- Mantiene las tablas nuevas bajo la política temporal abierta del prototipo.
DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'plantas', 'inventario_talleres', 'solicitudes_cotizacion',
    'mensajes_chat', 'notificaciones', 'envios'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS hackathon_acceso_total ON public.%I', table_name);
    EXECUTE format(
      'CREATE POLICY hackathon_acceso_total ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)',
      table_name
    );
  END LOOP;
END;
$$;

GRANT SELECT, INSERT, UPDATE ON
  public.plantas, public.inventario_talleres, public.solicitudes_cotizacion,
  public.mensajes_chat, public.notificaciones, public.envios
TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.ordenes_criticas, public.talleres, public.fletes_retorno
TO anon, authenticated, service_role;
GRANT SELECT ON public.v_ordenes_operativas, public.v_resumen_operacion TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.crear_solicitud_presupuesto(
  UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT
) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.aceptar_presupuesto_y_crear_envio(
  UUID, UUID, JSONB, NUMERIC, NUMERIC
) TO anon, authenticated, service_role;

COMMIT;
