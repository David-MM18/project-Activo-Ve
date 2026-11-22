-- ============================================================
-- Activo VE - Entrega con código QR.
--  1. El transportista genera un código de entrega para su envío en camino
--     (generar_codigo_entrega). Se muestra como QR y se guarda solo su huella SHA-256.
--  2. El comprador escanea el QR (o escribe el código) y confirma la entrega
--     (confirmar_entrega). El envío pasa a 'entregado'.
--  3. El comprador ve los datos del transportista asignado (info_transportista_envio):
--     nombre, teléfono, vehículo, placa y carrocería. La capacidad no se devuelve.
-- La tabla codigos_entrega no tiene políticas: no se lee ni escribe por REST.
-- ============================================================

BEGIN;

ALTER TABLE public.envios ADD COLUMN IF NOT EXISTS entregado_en TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.codigos_entrega (
  envio_id UUID PRIMARY KEY REFERENCES public.envios(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.codigos_entrega ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.codigos_entrega FROM anon, authenticated;

-- 1. Código nuevo para un envío en camino de la ruta del transportista.
CREATE OR REPLACE FUNCTION public.generar_codigo_entrega(p_envio_id UUID, p_flete_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_envio public.envios;
  v_codigo TEXT;
BEGIN
  SELECT * INTO v_envio FROM public.envios WHERE id = p_envio_id;
  IF NOT FOUND OR v_envio.flete_id IS DISTINCT FROM p_flete_id OR v_envio.estado <> 'en_camino' THEN
    RAISE EXCEPTION 'Este envío no está en camino en tu ruta' USING ERRCODE = 'P0001';
  END IF;

  -- 8 caracteres hexadecimales. Cada código nuevo reemplaza al anterior.
  v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.codigos_entrega (envio_id, hash, creado_en)
  VALUES (p_envio_id, encode(sha256(convert_to(v_codigo, 'UTF8')), 'hex'), now())
  ON CONFLICT (envio_id) DO UPDATE SET hash = EXCLUDED.hash, creado_en = EXCLUDED.creado_en;

  RETURN jsonb_build_object('envio_id', p_envio_id, 'codigo', v_codigo);
END;
$$;

-- 2. Confirmación de la entrega con el código.
CREATE OR REPLACE FUNCTION public.confirmar_entrega(p_envio_id UUID, p_codigo TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_envio public.envios;
  v_hash TEXT;
BEGIN
  SELECT * INTO v_envio FROM public.envios WHERE id = p_envio_id;
  IF NOT FOUND OR v_envio.estado <> 'en_camino' THEN
    RAISE EXCEPTION 'Este envío no está en camino' USING ERRCODE = 'P0001';
  END IF;

  SELECT hash INTO v_hash FROM public.codigos_entrega WHERE envio_id = p_envio_id;
  IF v_hash IS NULL
     OR v_hash <> encode(sha256(convert_to(upper(trim(COALESCE(p_codigo, ''))), 'UTF8')), 'hex') THEN
    RAISE EXCEPTION 'El código no corresponde a este envío' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.envios SET estado = 'entregado', entregado_en = now() WHERE id = p_envio_id;
  DELETE FROM public.codigos_entrega WHERE envio_id = p_envio_id;

  RETURN jsonb_build_object('envio_id', p_envio_id, 'estado', 'entregado');
END;
$$;

-- 3. Datos del transportista asignado, sin capacidad ni documento.
CREATE OR REPLACE FUNCTION public.info_transportista_envio(p_envio_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_perfil UUID;
  v_info JSONB;
BEGIN
  SELECT f.perfil_id INTO v_perfil
    FROM public.envios e
    JOIN public.fletes_retorno f ON f.id = e.flete_id
   WHERE e.id = p_envio_id;
  IF v_perfil IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
           'nombre', p.nombre,
           'telefono', p.telefono,
           'vehiculo', p.datos->>'vehiculo',
           'placa', p.datos->>'placa',
           'carroceria', p.datos->>'carroceria')
    INTO v_info
    FROM public.perfiles p
   WHERE p.id = v_perfil;
  RETURN v_info;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generar_codigo_entrega(UUID, UUID) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirmar_entrega(UUID, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.info_transportista_envio(UUID) TO anon, authenticated, service_role;

COMMIT;
