-- ============================================================
-- Activo VE - Documento según tipo de cuenta y empresa del transportista.
--  * Transportista (persona natural): cédula V- o E-. Nunca RIF.
--  * Planta y taller (personas jurídicas): RIF J- o G-.
--  * Al publicar una ruta, la empresa sale del registro del transportista;
--    no se pide ni se muestra el nombre personal.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.validar_documento_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.rol = 'transportista' AND NEW.documento !~ '^[VE]-?[0-9]{6,9}$' THEN
    RAISE EXCEPTION 'La cédula del transportista debe empezar con V- o E- (no es RIF)'
      USING ERRCODE = '22023';
  END IF;
  IF NEW.rol IN ('comprador', 'vendedor') AND NEW.documento !~ '^[JG]-?[0-9]{8}-?[0-9]$' THEN
    RAISE EXCEPTION 'El RIF de la empresa debe empezar con J- o G- (ejemplo J-12345678-9)'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_validar_documento ON public.perfiles;
CREATE TRIGGER activo_validar_documento
BEFORE INSERT OR UPDATE OF rol, documento ON public.perfiles
FOR EACH ROW EXECUTE FUNCTION public.validar_documento_perfil();

-- La empresa del transporte es la del registro (datos.empresa) o un nombre genérico.
-- El parámetro p_empresa se ignora a propósito: el nombre personal no se publica.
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
  v_empresa TEXT;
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

  v_empresa := COALESCE(NULLIF(trim(v_perfil.datos->>'empresa'), ''), 'Transporte independiente');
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
    v_empresa, trim(p_tipo_unidad),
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

-- Rutas ya publicadas con nombre personal: se dejan con el nombre genérico.
UPDATE public.fletes_retorno f
   SET empresa_transporte = 'Transporte independiente'
  FROM public.perfiles p
 WHERE f.perfil_id = p.id
   AND p.rol = 'transportista'
   AND NULLIF(trim(p.datos->>'empresa'), '') IS NULL;

COMMIT;
