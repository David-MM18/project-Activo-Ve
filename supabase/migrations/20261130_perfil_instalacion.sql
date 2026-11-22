-- ============================================================
-- Activo VE - Perfil de cada cuenta e instalación con contratista.
--  * obtener_perfil / actualizar_perfil: el usuario ve y edita su propio perfil
--    (nunca se devuelve el hash de la contraseña).
--  * Taller: puede ofrecer instalación con un contratista y un precio.
--  * Planta: elige si incluye la instalación. Se suma un recargo (configuracion_plataforma).
-- ============================================================

BEGIN;

INSERT INTO public.configuracion_plataforma (clave, valor, descripcion) VALUES
  ('recargo_instalacion_pct', 15,
   'Recargo de la plataforma sobre la instalación hecha por un contratista.')
ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, descripcion = EXCLUDED.descripcion;

-- ------------------------------------------------------------
-- 1. Perfil
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.obtener_perfil(p_perfil_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'perfil_id', p.id,
    'rol', p.rol,
    'nombre', p.nombre,
    'correo', p.correo,
    'documento', p.documento,
    'telefono', p.telefono,
    'datos', p.datos,
    'creado', p.created_at
  )
  FROM public.perfiles p
  WHERE p.id = p_perfil_id;
$$;

-- Solo se actualizan campos de contacto y los datos propios del rol.
CREATE OR REPLACE FUNCTION public.actualizar_perfil(
  p_perfil_id UUID,
  p_telefono TEXT,
  p_datos JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_perfil public.perfiles;
  v_permitidos TEXT[];
  v_nuevos JSONB := '{}'::jsonb;
  v_clave TEXT;
BEGIN
  SELECT * INTO v_perfil FROM public.perfiles WHERE id = p_perfil_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta no existe' USING ERRCODE = 'P0002';
  END IF;

  v_permitidos := CASE v_perfil.rol
    WHEN 'transportista' THEN ARRAY['vehiculo', 'placa', 'carroceria', 'carga_maxima_kg', 'tipos_carga', 'restricciones', 'zona', 'empresa']
    WHEN 'vendedor' THEN ARRAY['procesos', 'materiales', 'tiempo_fabricacion_hrs', 'tarifa_estimada_usd']
    ELSE ARRAY[]::TEXT[]
  END;

  FOR v_clave IN SELECT jsonb_object_keys(COALESCE(p_datos, '{}'::jsonb)) LOOP
    IF v_clave = ANY (v_permitidos) THEN
      v_nuevos := v_nuevos || jsonb_build_object(v_clave, p_datos -> v_clave);
    END IF;
  END LOOP;

  UPDATE public.perfiles
     SET telefono = NULLIF(trim(COALESCE(p_telefono, '')), ''),
         datos = datos || v_nuevos
   WHERE id = p_perfil_id;

  -- Ficha de taller: mantiene sincronizados los datos operativos.
  IF v_perfil.rol = 'vendedor' THEN
    UPDATE public.talleres
       SET procesos = COALESCE(
             (SELECT array_agg(trim(x)) FROM unnest(string_to_array(v_nuevos->>'procesos', ',')) x WHERE trim(x) <> ''),
             procesos),
           materiales_maneja = COALESCE(
             (SELECT array_agg(trim(x)) FROM unnest(string_to_array(v_nuevos->>'materiales', ',')) x WHERE trim(x) <> ''),
             materiales_maneja),
           tiempo_fabricacion_hrs = COALESCE(NULLIF(v_nuevos->>'tiempo_fabricacion_hrs', '')::NUMERIC, tiempo_fabricacion_hrs),
           tarifa_estimada_usd = COALESCE(NULLIF(v_nuevos->>'tarifa_estimada_usd', '')::NUMERIC, tarifa_estimada_usd),
           telefono_contacto = NULLIF(trim(COALESCE(p_telefono, '')), '')
     WHERE perfil_id = p_perfil_id;
  END IF;

  RETURN public.obtener_perfil(p_perfil_id);
END;
$$;

-- ------------------------------------------------------------
-- 2. Instalación con contratista (la ofrece el taller en su oferta)
-- ------------------------------------------------------------
ALTER TABLE public.talleres ADD COLUMN IF NOT EXISTS telefono_contacto TEXT;

ALTER TABLE public.solicitudes_cotizacion
  ADD COLUMN IF NOT EXISTS instalacion_ofrecida BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS instalacion_solicitada BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contratista_nombre TEXT,
  ADD COLUMN IF NOT EXISTS contratista_especialidad TEXT,
  ADD COLUMN IF NOT EXISTS precio_instalacion_usd NUMERIC;

ALTER TABLE public.cobros
  ADD COLUMN IF NOT EXISTS instalacion_usd NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recargo_instalacion_usd NUMERIC NOT NULL DEFAULT 0;

-- La planta decide si incluye la instalación, mientras el presupuesto está pendiente.
CREATE OR REPLACE FUNCTION public.elegir_instalacion(p_solicitud_id UUID, p_solicitada BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fila public.solicitudes_cotizacion;
BEGIN
  UPDATE public.solicitudes_cotizacion
     SET instalacion_solicitada = p_solicitada, updated_at = now()
   WHERE id = p_solicitud_id
     AND estado = 'presupuesto_enviado'
     AND instalacion_ofrecida = true
   RETURNING * INTO v_fila;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Esta oferta no incluye instalación o ya no está pendiente' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('solicitud_id', v_fila.id, 'instalacion_solicitada', v_fila.instalacion_solicitada);
END;
$$;

-- Cobro: repuesto + instalación + recargo de la plataforma; IVA sobre el total.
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
  v_recargo_pct NUMERIC;
  v_repuesto NUMERIC := 0;
  v_instalacion NUMERIC := 0;
  v_recargo NUMERIC := 0;
  v_subtotal NUMERIC;
  v_iva_usd NUMERIC;
  v_com_usd NUMERIC;
  v_flete public.fletes_retorno;
  v_sol public.solicitudes_cotizacion;
  v_neto_trans NUMERIC := 0;
BEGIN
  SELECT valor INTO v_iva FROM public.configuracion_plataforma WHERE clave = 'iva_pct';
  SELECT valor INTO v_com_prov FROM public.configuracion_plataforma WHERE clave = 'comision_proveedor_pct';
  SELECT valor INTO v_com_trans FROM public.configuracion_plataforma WHERE clave = 'comision_transportista_pct';
  SELECT valor INTO v_recargo_pct FROM public.configuracion_plataforma WHERE clave = 'recargo_instalacion_pct';

  SELECT * INTO v_sol FROM public.solicitudes_cotizacion WHERE id = NEW.solicitud_id;
  v_repuesto := COALESCE(v_sol.precio_ofertado_usd, 0);
  IF v_sol.instalacion_solicitada THEN
    v_instalacion := COALESCE(v_sol.precio_instalacion_usd, 0);
    v_recargo := ROUND(v_instalacion * v_recargo_pct / 100, 2);
  END IF;

  v_subtotal := v_repuesto + v_instalacion + v_recargo;
  v_iva_usd := ROUND(v_subtotal * v_iva / 100, 2);
  -- La comisión del taller se calcula sobre lo que cobra él (repuesto + instalación).
  v_com_usd := ROUND((v_repuesto + v_instalacion) * v_com_prov / 100, 2);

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
    comision_proveedor_pct, comision_proveedor_usd, neto_proveedor_usd, neto_transportista_usd,
    instalacion_usd, recargo_instalacion_usd
  ) VALUES (
    NEW.id, NEW.solicitud_id, v_subtotal, v_iva, v_iva_usd, v_subtotal + v_iva_usd,
    v_com_prov, v_com_usd, (v_repuesto + v_instalacion) - v_com_usd, v_neto_trans,
    v_instalacion, v_recargo
  );
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.obtener_perfil(UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.actualizar_perfil(UUID, TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.elegir_instalacion(UUID, BOOLEAN) TO anon, authenticated, service_role;

COMMIT;
