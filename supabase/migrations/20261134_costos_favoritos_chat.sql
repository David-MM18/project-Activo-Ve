-- ============================================================
-- Activo VE - Costos completos, proveedores favoritos y chat ordenado.
--  1. Cobro: repuesto + instalación + recargo + costo de envío, más IVA.
--     - El recargo de la plataforma (15 %) se aplica solo sobre el producto, y solo
--       cuando la planta incluye la instalación que ofreció el taller.
--     - El costo de envío sale de la ruta del transportista elegido al pagar
--       (tarifa base + tarifa por hora × ida y vuelta). El envío usa esa misma ruta.
--  2. Proveedores favoritos: una planta solo puede guardar como favorito a un taller
--     con el que ya tiene un pedido aceptado.
--  3. Cada mensaje nuevo actualiza la fecha de la solicitud, para ordenar por lo más reciente.
-- ============================================================

BEGIN;

ALTER TABLE public.cobros
  ADD COLUMN IF NOT EXISTS costo_envio_usd NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS flete_id UUID REFERENCES public.fletes_retorno(id) ON DELETE SET NULL;

-- 1. Cobro con envío y recargo solo sobre el producto
CREATE OR REPLACE FUNCTION public.preparar_pago(p_solicitud_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sol public.solicitudes_cotizacion;
  v_taller public.talleres;
  v_cobro public.cobros;
  v_flete public.fletes_retorno;
  v_iva NUMERIC;
  v_com_prov NUMERIC;
  v_com_trans NUMERIC;
  v_recargo_pct NUMERIC;
  v_repuesto NUMERIC;
  v_instalacion NUMERIC := 0;
  v_recargo NUMERIC := 0;
  v_envio NUMERIC;
  v_subtotal NUMERIC;
  v_iva_usd NUMERIC;
  v_com_usd NUMERIC;
  v_neto_trans NUMERIC;
BEGIN
  SELECT * INTO v_sol FROM public.solicitudes_cotizacion WHERE id = p_solicitud_id;
  IF NOT FOUND OR v_sol.estado <> 'presupuesto_enviado' THEN
    RAISE EXCEPTION 'Esta solicitud no tiene un presupuesto pendiente de pago' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_cobro FROM public.cobros WHERE solicitud_id = p_solicitud_id;
  IF FOUND THEN
    RETURN jsonb_build_object('cobro_id', v_cobro.id, 'total_pagar_usd', v_cobro.total_pagar_usd,
                              'estado', v_cobro.estado);
  END IF;

  SELECT * INTO v_taller FROM public.talleres WHERE id = v_sol.taller_id;
  SELECT valor INTO v_iva FROM public.configuracion_plataforma WHERE clave = 'iva_pct';
  SELECT valor INTO v_com_prov FROM public.configuracion_plataforma WHERE clave = 'comision_proveedor_pct';
  SELECT valor INTO v_com_trans FROM public.configuracion_plataforma WHERE clave = 'comision_transportista_pct';
  SELECT valor INTO v_recargo_pct FROM public.configuracion_plataforma WHERE clave = 'recargo_instalacion_pct';

  -- Transporte: la ruta disponible más cercana al taller (y de menor tarifa por hora).
  SELECT f.* INTO v_flete
    FROM public.fletes_retorno f
   WHERE f.estado = 'en_ruta' AND f.espacio_disponible_pct > 0 AND f.origen_latitud IS NOT NULL
     AND v_taller.latitud IS NOT NULL
   ORDER BY ((f.origen_latitud - v_taller.latitud) ^ 2 + (f.origen_longitud - v_taller.longitud) ^ 2),
            f.tarifa_hora_usd
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No hay un transporte disponible para esta ruta' USING ERRCODE = '23514';
  END IF;

  v_repuesto := COALESCE(v_sol.precio_ofertado_usd, 0);
  IF v_sol.instalacion_solicitada THEN
    v_instalacion := COALESCE(v_sol.precio_instalacion_usd, 0);
    -- El recargo de la plataforma es sobre el producto, no sobre la instalación.
    v_recargo := ROUND(v_repuesto * v_recargo_pct / 100, 2);
  END IF;
  v_envio := ROUND(v_flete.tarifa_base_usd
                   + v_flete.tarifa_hora_usd * (v_flete.eta_horas + v_flete.eta_retorno_horas), 2);

  v_subtotal := v_repuesto + v_instalacion + v_recargo + v_envio;
  v_iva_usd := ROUND(v_subtotal * v_iva / 100, 2);
  -- El taller paga comisión sobre lo que cobra él (repuesto + instalación).
  v_com_usd := ROUND((v_repuesto + v_instalacion) * v_com_prov / 100, 2);
  v_neto_trans := ROUND(v_envio * (100 - v_com_trans) / 100, 2);

  INSERT INTO public.cobros (
    envio_id, solicitud_id, subtotal_usd, iva_pct, iva_usd, total_pagar_usd,
    comision_proveedor_pct, comision_proveedor_usd, neto_proveedor_usd, neto_transportista_usd,
    instalacion_usd, recargo_instalacion_usd, costo_envio_usd, flete_id
  ) VALUES (
    NULL, p_solicitud_id, v_subtotal, v_iva, v_iva_usd, v_subtotal + v_iva_usd,
    v_com_prov, v_com_usd, (v_repuesto + v_instalacion) - v_com_usd, v_neto_trans,
    v_instalacion, v_recargo, v_envio, v_flete.id
  )
  RETURNING * INTO v_cobro;

  RETURN jsonb_build_object('cobro_id', v_cobro.id, 'total_pagar_usd', v_cobro.total_pagar_usd,
                            'estado', v_cobro.estado);
END;
$$;

-- 2. Proveedores favoritos
CREATE TABLE IF NOT EXISTS public.proveedores_favoritos (
  planta_id UUID NOT NULL REFERENCES public.plantas(id) ON DELETE CASCADE,
  taller_id UUID NOT NULL REFERENCES public.talleres(id) ON DELETE CASCADE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (planta_id, taller_id)
);
ALTER TABLE public.proveedores_favoritos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hackathon_acceso_total ON public.proveedores_favoritos;
CREATE POLICY hackathon_acceso_total ON public.proveedores_favoritos FOR ALL USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.guardar_favorito(p_planta_id UUID, p_taller_id UUID, p_guardar BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_guardar THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.solicitudes_cotizacion s
        JOIN public.ordenes_criticas o ON o.id = s.orden_id
       WHERE o.planta_id = p_planta_id AND s.taller_id = p_taller_id AND s.estado = 'aceptada'
    ) THEN
      RAISE EXCEPTION 'Solo puedes guardar como favorito a un proveedor con el que ya tienes un pedido aceptado'
        USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.proveedores_favoritos (planta_id, taller_id)
    VALUES (p_planta_id, p_taller_id)
    ON CONFLICT (planta_id, taller_id) DO NOTHING;
  ELSE
    DELETE FROM public.proveedores_favoritos WHERE planta_id = p_planta_id AND taller_id = p_taller_id;
  END IF;
  RETURN jsonb_build_object('taller_id', p_taller_id, 'favorito', p_guardar);
END;
$$;

-- 3. Último movimiento de la solicitud = último mensaje
CREATE OR REPLACE FUNCTION public.marcar_solicitud_con_mensaje()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.solicitudes_cotizacion SET updated_at = now() WHERE id = NEW.solicitud_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_marcar_solicitud_con_mensaje ON public.mensajes_chat;
CREATE TRIGGER activo_marcar_solicitud_con_mensaje
AFTER INSERT ON public.mensajes_chat
FOR EACH ROW EXECUTE FUNCTION public.marcar_solicitud_con_mensaje();

GRANT EXECUTE ON FUNCTION public.preparar_pago(UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.guardar_favorito(UUID, UUID, BOOLEAN) TO anon, authenticated, service_role;

COMMIT;
