-- ============================================================
-- Activo VE - El pago va antes del envío.
--  1. preparar_pago: la planta genera el cobro con el total a pagar
--     (repuesto, instalación, recargo, IVA) en cuanto recibe el presupuesto.
--  2. Un envío solo se puede crear si su solicitud tiene el cobro pagado
--     (trigger activo_exigir_pago_antes_de_envio).
--  3. Al crear el envío, el cobro ya existente se asocia al envío y
--     se calcula la ganancia del transportista.
--  4. Una vez pagado el cobro no se puede cambiar la instalación.
-- ============================================================

BEGIN;

-- 1. Preparar el cobro antes del envío
CREATE OR REPLACE FUNCTION public.preparar_pago(p_solicitud_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sol public.solicitudes_cotizacion;
  v_cobro public.cobros;
  v_iva NUMERIC;
  v_com_prov NUMERIC;
  v_recargo_pct NUMERIC;
  v_repuesto NUMERIC;
  v_instalacion NUMERIC := 0;
  v_recargo NUMERIC := 0;
  v_subtotal NUMERIC;
  v_iva_usd NUMERIC;
  v_com_usd NUMERIC;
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

  SELECT valor INTO v_iva FROM public.configuracion_plataforma WHERE clave = 'iva_pct';
  SELECT valor INTO v_com_prov FROM public.configuracion_plataforma WHERE clave = 'comision_proveedor_pct';
  SELECT valor INTO v_recargo_pct FROM public.configuracion_plataforma WHERE clave = 'recargo_instalacion_pct';

  v_repuesto := COALESCE(v_sol.precio_ofertado_usd, 0);
  IF v_sol.instalacion_solicitada THEN
    v_instalacion := COALESCE(v_sol.precio_instalacion_usd, 0);
    v_recargo := ROUND(v_instalacion * v_recargo_pct / 100, 2);
  END IF;
  v_subtotal := v_repuesto + v_instalacion + v_recargo;
  v_iva_usd := ROUND(v_subtotal * v_iva / 100, 2);
  v_com_usd := ROUND((v_repuesto + v_instalacion) * v_com_prov / 100, 2);

  INSERT INTO public.cobros (
    envio_id, solicitud_id, subtotal_usd, iva_pct, iva_usd, total_pagar_usd,
    comision_proveedor_pct, comision_proveedor_usd, neto_proveedor_usd, neto_transportista_usd,
    instalacion_usd, recargo_instalacion_usd
  ) VALUES (
    NULL, p_solicitud_id, v_subtotal, v_iva, v_iva_usd, v_subtotal + v_iva_usd,
    v_com_prov, v_com_usd, (v_repuesto + v_instalacion) - v_com_usd, 0,
    v_instalacion, v_recargo
  )
  RETURNING * INTO v_cobro;

  RETURN jsonb_build_object('cobro_id', v_cobro.id, 'total_pagar_usd', v_cobro.total_pagar_usd,
                            'estado', v_cobro.estado);
END;
$$;

-- 2. Un envío exige cobro pagado para su solicitud
CREATE OR REPLACE FUNCTION public.exigir_pago_antes_de_envio()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.solicitud_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cobros
     WHERE solicitud_id = NEW.solicitud_id AND estado = 'pagado'
  ) THEN
    RAISE EXCEPTION 'Paga el presupuesto antes de iniciar el envío' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS activo_exigir_pago_antes_de_envio ON public.envios;
CREATE TRIGGER activo_exigir_pago_antes_de_envio
BEFORE INSERT ON public.envios
FOR EACH ROW EXECUTE FUNCTION public.exigir_pago_antes_de_envio();

-- 3. Al crear el envío: asociar el cobro pagado y calcular la ganancia del transportista
CREATE OR REPLACE FUNCTION public.calcular_cobro_envio()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_com_trans NUMERIC;
  v_flete public.fletes_retorno;
  v_neto_trans NUMERIC := 0;
  v_cobro public.cobros;
BEGIN
  SELECT valor INTO v_com_trans FROM public.configuracion_plataforma WHERE clave = 'comision_transportista_pct';

  IF NEW.flete_id IS NOT NULL THEN
    SELECT * INTO v_flete FROM public.fletes_retorno WHERE id = NEW.flete_id;
    IF FOUND THEN
      v_neto_trans := ROUND(
        (v_flete.tarifa_base_usd
          + v_flete.tarifa_hora_usd * (v_flete.eta_horas + v_flete.eta_retorno_horas))
        * (100 - v_com_trans) / 100, 2);
    END IF;
  END IF;

  UPDATE public.cobros
     SET envio_id = NEW.id, neto_transportista_usd = v_neto_trans
   WHERE solicitud_id = NEW.solicitud_id AND envio_id IS NULL
  RETURNING * INTO v_cobro;

  IF NOT FOUND THEN
    -- Envío sin cobro previo (datos antiguos): se calcula el cobro completo.
    PERFORM public.preparar_pago(NEW.solicitud_id);
    UPDATE public.cobros
       SET envio_id = NEW.id, neto_transportista_usd = v_neto_trans
     WHERE solicitud_id = NEW.solicitud_id AND envio_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Con el cobro creado, la instalación ya no puede cambiar
CREATE OR REPLACE FUNCTION public.elegir_instalacion(p_solicitud_id UUID, p_solicitada BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fila public.solicitudes_cotizacion;
BEGIN
  IF EXISTS (SELECT 1 FROM public.cobros WHERE solicitud_id = p_solicitud_id) THEN
    RAISE EXCEPTION 'El cobro ya fue generado; no se puede cambiar la instalación' USING ERRCODE = 'P0001';
  END IF;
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

GRANT EXECUTE ON FUNCTION public.preparar_pago(UUID) TO anon, authenticated, service_role;

COMMIT;
