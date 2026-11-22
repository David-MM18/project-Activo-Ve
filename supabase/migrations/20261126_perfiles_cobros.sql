-- ============================================================
-- Activo VE - Perfil de taller, capacidad real del vehículo,
--             publicación de rutas por el servidor y cobro con IVA y comisiones.
--
-- Depende de: 20261121_init_schema, 20261123_marketplace_workflow,
--             20261125_cuentas_y_filtros.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Configuración de cobros (editable sin tocar código)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.configuracion_plataforma (
  clave TEXT PRIMARY KEY,
  valor NUMERIC NOT NULL,
  descripcion TEXT NOT NULL
);

INSERT INTO public.configuracion_plataforma (clave, valor, descripcion) VALUES
  ('iva_pct', 16, 'IVA aplicado al total que paga la planta.'),
  ('comision_proveedor_pct', 5, 'Comisión de la plataforma descontada al taller.'),
  ('comision_transportista_pct', 10, 'Comisión descontada a la tarifa del transportista.')
ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, descripcion = EXCLUDED.descripcion;

ALTER TABLE public.configuracion_plataforma ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hackathon_acceso_total ON public.configuracion_plataforma;
CREATE POLICY hackathon_acceso_total ON public.configuracion_plataforma
  FOR SELECT TO anon, authenticated USING (true);

-- ------------------------------------------------------------
-- 2. Perfil de taller
-- ------------------------------------------------------------
ALTER TABLE public.talleres
  ADD COLUMN IF NOT EXISTS perfil_id UUID REFERENCES public.perfiles(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 3. Registro: ahora también crea la ficha de taller para el rol vendedor.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_perfil(
  p_rol TEXT,
  p_nombre TEXT,
  p_correo TEXT,
  p_password TEXT,
  p_documento TEXT,
  p_telefono TEXT,
  p_datos JSONB,
  p_latitud NUMERIC,
  p_longitud NUMERIC,
  p_direccion TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id UUID;
  v_correo TEXT := lower(trim(COALESCE(p_correo, '')));
  v_datos JSONB := COALESCE(p_datos, '{}'::jsonb);
  v_procesos TEXT[];
  v_materiales TEXT[];
BEGIN
  IF p_rol NOT IN ('comprador', 'vendedor', 'transportista') THEN
    RAISE EXCEPTION 'Tipo de cuenta no válido' USING ERRCODE = '22023';
  END IF;
  IF length(trim(COALESCE(p_nombre, ''))) < 2 THEN
    RAISE EXCEPTION 'Indica el nombre de la cuenta' USING ERRCODE = '22023';
  END IF;
  IF v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Revisa el correo electrónico' USING ERRCODE = '22023';
  END IF;
  IF length(COALESCE(p_password, '')) < 8 THEN
    RAISE EXCEPTION 'La contraseña debe tener al menos 8 caracteres' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.perfiles WHERE correo = v_correo) THEN
    RAISE EXCEPTION 'Ya existe una cuenta con ese correo' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.perfiles (rol, nombre, correo, password_hash, documento, telefono, datos)
  VALUES (
    p_rol,
    trim(p_nombre),
    v_correo,
    crypt(p_password, gen_salt('bf')),
    trim(COALESCE(p_documento, '')),
    NULLIF(trim(COALESCE(p_telefono, '')), ''),
    v_datos
  )
  RETURNING id INTO v_id;

  IF p_rol = 'comprador' THEN
    INSERT INTO public.plantas (nombre, rif, direccion, latitud, longitud, correo_contacto, perfil_id)
    VALUES (
      trim(p_nombre),
      trim(COALESCE(p_documento, '')),
      COALESCE(NULLIF(trim(COALESCE(p_direccion, '')), ''), 'Dirección por confirmar'),
      p_latitud,
      p_longitud,
      v_correo,
      v_id
    );
  END IF;

  IF p_rol = 'vendedor' THEN
    SELECT COALESCE(array_agg(trim(x)) FILTER (WHERE trim(x) <> ''), ARRAY['General'])
      INTO v_procesos
      FROM unnest(string_to_array(COALESCE(v_datos->>'procesos', ''), ',')) AS x;
    SELECT COALESCE(array_agg(trim(x)) FILTER (WHERE trim(x) <> ''), ARRAY['General'])
      INTO v_materiales
      FROM unnest(string_to_array(COALESCE(v_datos->>'materiales', ''), ',')) AS x;

    INSERT INTO public.talleres (
      nombre, zona_industrial, procesos, materiales_maneja,
      tiempo_fabricacion_hrs, tarifa_estimada_usd, disponible,
      latitud, longitud, correo_contacto, perfil_id
    ) VALUES (
      trim(p_nombre),
      COALESCE(NULLIF(trim(COALESCE(p_direccion, '')), ''), 'Zona por confirmar'),
      v_procesos,
      v_materiales,
      GREATEST(COALESCE(NULLIF(v_datos->>'tiempo_fabricacion_hrs', '')::NUMERIC, 24), 0.5),
      GREATEST(COALESCE(NULLIF(v_datos->>'tarifa_estimada_usd', '')::NUMERIC, 0), 0),
      true,
      p_latitud,
      p_longitud,
      v_correo,
      v_id
    );
  END IF;

  RETURN jsonb_build_object('perfil_id', v_id, 'rol', p_rol, 'nombre', trim(p_nombre));
END;
$$;

-- ------------------------------------------------------------
-- 4. Publicación de ruta por el servidor. La capacidad sale del perfil
--    del vehículo y nunca viaja desde la pantalla.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.publicar_ruta_transportista(
  p_perfil_id UUID,
  p_empresa TEXT,
  p_tipo_unidad TEXT,
  p_origen_nombre TEXT,
  p_destino_nombre TEXT,
  p_origen_lat NUMERIC,
  p_origen_lng NUMERIC,
  p_destino_lat NUMERIC,
  p_destino_lng NUMERIC,
  p_salida TIMESTAMPTZ,
  p_tarifa_hora_usd NUMERIC,
  p_eta_ida_horas NUMERIC,
  p_eta_retorno_horas NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_perfil public.perfiles;
  v_capacidad NUMERIC;
  v_fila public.fletes_retorno;
  v_retorno NUMERIC;
BEGIN
  SELECT * INTO v_perfil FROM public.perfiles WHERE id = p_perfil_id AND rol = 'transportista';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta de transportista no existe' USING ERRCODE = 'P0002';
  END IF;

  v_capacidad := NULLIF(v_perfil.datos->>'carga_maxima_kg', '')::NUMERIC;
  IF v_capacidad IS NULL OR v_capacidad <= 0 THEN
    RAISE EXCEPTION 'Tu perfil no tiene la capacidad del vehículo registrada' USING ERRCODE = '22023';
  END IF;
  IF p_tarifa_hora_usd IS NULL OR p_tarifa_hora_usd <= 0 THEN
    RAISE EXCEPTION 'La tarifa por hora debe ser mayor que cero' USING ERRCODE = '22023';
  END IF;

  -- Tarifa de retorno = tarifa por hora × horas de ida y retorno (fórmula Uber con base 0).
  v_retorno := ROUND(p_tarifa_hora_usd * (p_eta_ida_horas + p_eta_retorno_horas), 2);

  INSERT INTO public.fletes_retorno (
    codigo_unidad, empresa_transporte, tipo_unidad, ruta_corredor,
    espacio_disponible_pct, tarifa_regular_usd, tarifa_retorno_usd,
    tarifa_base_usd, tarifa_hora_usd, eta_horas, eta_retorno_horas, estado,
    salida_estimada, origen_nombre, destino_nombre,
    origen_latitud, origen_longitud, destino_latitud, destino_longitud,
    carga_maxima_kg, carga_actual_kg, carga_disponible_kg, perfil_id
  ) VALUES (
    'U-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    trim(p_empresa), trim(p_tipo_unidad),
    trim(p_origen_nombre) || ' -> ' || trim(p_destino_nombre),
    100, v_retorno * 2, v_retorno,
    0, p_tarifa_hora_usd, p_eta_ida_horas, p_eta_retorno_horas, 'en_ruta',
    p_salida, trim(p_origen_nombre), trim(p_destino_nombre),
    p_origen_lat, p_origen_lng, p_destino_lat, p_destino_lng,
    v_capacidad, 0, v_capacidad, v_perfil.id
  )
  RETURNING * INTO v_fila;

  RETURN jsonb_build_object('flete_id', v_fila.id, 'estado', v_fila.estado);
END;
$$;

-- ------------------------------------------------------------
-- 5. Cobros: se generan al iniciar un envío (aceptar presupuesto).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cobros (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  envio_id UUID UNIQUE REFERENCES public.envios(id) ON DELETE CASCADE,
  solicitud_id UUID REFERENCES public.solicitudes_cotizacion(id) ON DELETE SET NULL,
  subtotal_usd NUMERIC NOT NULL,
  iva_pct NUMERIC NOT NULL,
  iva_usd NUMERIC NOT NULL,
  total_pagar_usd NUMERIC NOT NULL,
  comision_proveedor_pct NUMERIC NOT NULL,
  comision_proveedor_usd NUMERIC NOT NULL,
  neto_proveedor_usd NUMERIC NOT NULL,
  neto_transportista_usd NUMERIC NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagado')),
  pagado_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cobros ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hackathon_acceso_total ON public.cobros;
CREATE POLICY hackathon_acceso_total ON public.cobros
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON public.cobros TO anon, authenticated, service_role;
GRANT SELECT ON public.configuracion_plataforma TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.calcular_cobro_envio()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_iva NUMERIC;
  v_com_prov NUMERIC;
  v_com_trans NUMERIC;
  v_subtotal NUMERIC;
  v_iva_usd NUMERIC;
  v_com_usd NUMERIC;
  v_flete public.fletes_retorno;
  v_neto_trans NUMERIC := 0;
BEGIN
  SELECT valor INTO v_iva FROM public.configuracion_plataforma WHERE clave = 'iva_pct';
  SELECT valor INTO v_com_prov FROM public.configuracion_plataforma WHERE clave = 'comision_proveedor_pct';
  SELECT valor INTO v_com_trans FROM public.configuracion_plataforma WHERE clave = 'comision_transportista_pct';

  SELECT precio_ofertado_usd INTO v_subtotal
    FROM public.solicitudes_cotizacion WHERE id = NEW.solicitud_id;
  v_subtotal := COALESCE(v_subtotal, 0);
  v_iva_usd := ROUND(v_subtotal * v_iva / 100, 2);
  v_com_usd := ROUND(v_subtotal * v_com_prov / 100, 2);

  IF NEW.flete_id IS NOT NULL THEN
    SELECT * INTO v_flete FROM public.fletes_retorno WHERE id = NEW.flete_id;
    IF FOUND THEN
      v_neto_trans := ROUND(
        (v_flete.tarifa_base_usd
          + v_flete.tarifa_hora_usd * (v_flete.eta_horas + v_flete.eta_retorno_horas))
        * (100 - v_com_trans) / 100, 2);
    END IF;
  END IF;

  INSERT INTO public.cobros (
    envio_id, solicitud_id, subtotal_usd, iva_pct, iva_usd, total_pagar_usd,
    comision_proveedor_pct, comision_proveedor_usd, neto_proveedor_usd, neto_transportista_usd
  ) VALUES (
    NEW.id, NEW.solicitud_id, v_subtotal, v_iva, v_iva_usd, v_subtotal + v_iva_usd,
    v_com_prov, v_com_usd, v_subtotal - v_com_usd, v_neto_trans
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_cobro_al_iniciar_envio ON public.envios;
CREATE TRIGGER activo_cobro_al_iniciar_envio
AFTER INSERT ON public.envios
FOR EACH ROW EXECUTE FUNCTION public.calcular_cobro_envio();

-- Pago dentro de la app (simulado hasta conectar una pasarela real).
CREATE OR REPLACE FUNCTION public.pagar_cobro(p_cobro_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cobro public.cobros;
BEGIN
  UPDATE public.cobros
     SET estado = 'pagado', pagado_at = now()
   WHERE id = p_cobro_id AND estado = 'pendiente'
   RETURNING * INTO v_cobro;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cobro no existe o ya fue pagado' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('cobro_id', v_cobro.id, 'estado', v_cobro.estado);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_perfil(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_perfil(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publicar_ruta_transportista(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TIMESTAMPTZ, NUMERIC, NUMERIC, NUMERIC)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pagar_cobro(UUID) TO anon, authenticated, service_role;

COMMIT;
