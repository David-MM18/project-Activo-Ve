-- ============================================================
-- Activo VE - La instalación se cobra solo con el recargo.
--  El taller ya no pone precio al contratista. Si la planta incluye la instalación, el
--  cobro suma el recargo de la plataforma (15 % del precio del producto) y nada más.
--  El cobro queda: producto + recargo (si hay instalación) + costo de envío + IVA.
--  La comisión del taller se calcula solo sobre el producto.
-- ============================================================

BEGIN;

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
  -- Instalación con contratista: el cargo es el recargo de la plataforma sobre el producto.
  IF v_sol.instalacion_solicitada THEN
    v_recargo := ROUND(v_repuesto * v_recargo_pct / 100, 2);
  END IF;
  v_envio := ROUND(v_flete.tarifa_base_usd
                   + v_flete.tarifa_hora_usd * (v_flete.eta_horas + v_flete.eta_retorno_horas), 2);

  v_subtotal := v_repuesto + v_recargo + v_envio;
  v_iva_usd := ROUND(v_subtotal * v_iva / 100, 2);
  -- El taller paga comisión sobre el producto que vende.
  v_com_usd := ROUND(v_repuesto * v_com_prov / 100, 2);
  v_neto_trans := ROUND(v_envio * (100 - v_com_trans) / 100, 2);

  INSERT INTO public.cobros (
    envio_id, solicitud_id, subtotal_usd, iva_pct, iva_usd, total_pagar_usd,
    comision_proveedor_pct, comision_proveedor_usd, neto_proveedor_usd, neto_transportista_usd,
    instalacion_usd, recargo_instalacion_usd, costo_envio_usd, flete_id
  ) VALUES (
    NULL, p_solicitud_id, v_subtotal, v_iva, v_iva_usd, v_subtotal + v_iva_usd,
    v_com_prov, v_com_usd, v_repuesto - v_com_usd, v_neto_trans,
    0, v_recargo, v_envio, v_flete.id
  )
  RETURNING * INTO v_cobro;

  RETURN jsonb_build_object('cobro_id', v_cobro.id, 'total_pagar_usd', v_cobro.total_pagar_usd,
                            'estado', v_cobro.estado);
END;
$$;

GRANT EXECUTE ON FUNCTION public.preparar_pago(UUID) TO anon, authenticated, service_role;

COMMIT;
