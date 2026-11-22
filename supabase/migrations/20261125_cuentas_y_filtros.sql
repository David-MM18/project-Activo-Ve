-- ============================================================
-- Activo VE - Cuentas con UUID y contraseña cifrada
--                + búsqueda con filtros propuestos por la IA
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------
-- 1. Perfiles (cuentas). La contraseña se guarda cifrada (bcrypt).
--    Ninguna lectura directa desde el navegador: solo las funciones.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.perfiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rol TEXT NOT NULL CHECK (rol IN ('comprador', 'vendedor', 'transportista')),
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  documento TEXT NOT NULL,
  telefono TEXT,
  datos JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.perfiles FROM anon, authenticated;

ALTER TABLE public.plantas
  ADD COLUMN IF NOT EXISTS perfil_id UUID REFERENCES public.perfiles(id) ON DELETE SET NULL;
ALTER TABLE public.fletes_retorno
  ADD COLUMN IF NOT EXISTS perfil_id UUID REFERENCES public.perfiles(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 2. Registro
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
    COALESCE(p_datos, '{}'::jsonb)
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

  RETURN jsonb_build_object('perfil_id', v_id, 'rol', p_rol, 'nombre', trim(p_nombre));
END;
$$;

-- ------------------------------------------------------------
-- 3. Inicio de sesión: compara el hash, nunca la contraseña en claro.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.iniciar_sesion(p_correo TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  r public.perfiles;
BEGIN
  SELECT * INTO r FROM public.perfiles WHERE correo = lower(trim(COALESCE(p_correo, '')));
  IF NOT FOUND OR r.password_hash <> crypt(COALESCE(p_password, ''), r.password_hash) THEN
    RAISE EXCEPTION 'Correo o contraseña incorrectos' USING ERRCODE = '28000';
  END IF;
  RETURN jsonb_build_object('perfil_id', r.id, 'rol', r.rol, 'nombre', r.nombre, 'correo', r.correo);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_perfil(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.iniciar_sesion(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_perfil(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, NUMERIC, NUMERIC, TEXT)
  TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.iniciar_sesion(TEXT, TEXT) TO anon, authenticated, service_role;

-- ------------------------------------------------------------
-- 4. Búsqueda con filtros (tipo, precio máximo, distancia máxima).
--    Los criterios los propone la IA en la función buscar-proveedores.
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS public.buscar_proveedores(TEXT, NUMERIC, NUMERIC, INT);

CREATE OR REPLACE FUNCTION public.buscar_proveedores(
  p_consulta TEXT,
  p_planta_lat NUMERIC,
  p_planta_lng NUMERIC,
  p_limite INT DEFAULT 20,
  p_tipo TEXT DEFAULT 'ambos',
  p_precio_max NUMERIC DEFAULT NULL,
  p_distancia_max NUMERIC DEFAULT NULL
)
RETURNS TABLE (
  tipo TEXT,
  taller_id UUID,
  inventario_id UUID,
  nombre TEXT,
  zona TEXT,
  producto TEXT,
  descripcion TEXT,
  categoria TEXT,
  cantidad NUMERIC,
  unidad TEXT,
  precio_usd NUMERIC,
  tiempo_hrs NUMERIC,
  distancia_km NUMERIC,
  coincidencias INT,
  relevancia NUMERIC
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH tokens AS (
    SELECT DISTINCT t
      FROM regexp_split_to_table(translate(lower(COALESCE(p_consulta, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+') AS t
     WHERE length(t) >= 3
  ),
  total AS (
    SELECT COUNT(*)::INT AS n FROM tokens
  ),
  stock AS (
    SELECT
      'stock'::TEXT AS tipo,
      t.id AS taller_id,
      i.id AS inventario_id,
      t.nombre,
      t.zona_industrial AS zona,
      i.producto,
      i.descripcion,
      array_to_string(t.procesos, ', ') AS categoria,
      i.cantidad,
      i.unidad,
      i.precio_usd,
      NULL::NUMERIC AS tiempo_hrs,
      public.distancia_km(p_planta_lat, p_planta_lng, t.latitud, t.longitud) AS distancia_km,
      translate(lower(concat_ws(' ', i.producto, i.descripcion, t.nombre, t.zona_industrial,
        array_to_string(t.procesos, ' '), array_to_string(t.materiales_maneja, ' '))), 'áéíóúüñ', 'aeiouun') AS texto
    FROM public.inventario_talleres i
    JOIN public.talleres t ON t.id = i.taller_id
    WHERE i.disponible = true AND i.cantidad > 0 AND t.disponible = true
  ),
  fabricacion AS (
    SELECT
      'fabricacion'::TEXT AS tipo,
      t.id AS taller_id,
      NULL::UUID AS inventario_id,
      t.nombre,
      t.zona_industrial AS zona,
      NULL::TEXT AS producto,
      'Fabricación a medida · materiales: ' || array_to_string(t.materiales_maneja, ', ') AS descripcion,
      array_to_string(t.procesos, ', ') AS categoria,
      NULL::NUMERIC AS cantidad,
      NULL::TEXT AS unidad,
      t.tarifa_estimada_usd AS precio_usd,
      t.tiempo_fabricacion_hrs AS tiempo_hrs,
      public.distancia_km(p_planta_lat, p_planta_lng, t.latitud, t.longitud) AS distancia_km,
      translate(lower(concat_ws(' ', t.nombre, t.zona_industrial,
        array_to_string(t.procesos, ' '), array_to_string(t.materiales_maneja, ' '))), 'áéíóúüñ', 'aeiouun') AS texto
    FROM public.talleres t
    WHERE t.disponible = true
  ),
  todo AS (
    SELECT * FROM stock
    UNION ALL
    SELECT * FROM fabricacion
  ),
  puntuado AS (
    SELECT
      todo.*,
      (SELECT COUNT(*)::INT FROM tokens k WHERE todo.texto LIKE '%' || k.t || '%') AS hits
    FROM todo
  ),
  filtrado AS (
    SELECT p.*
      FROM puntuado p
     WHERE (p_tipo IS NULL OR p_tipo = 'ambos' OR p.tipo = p_tipo)
       AND (p_precio_max IS NULL OR p.precio_usd <= p_precio_max)
       AND (p_distancia_max IS NULL OR p.distancia_km <= p_distancia_max)
  )
  SELECT
    f.tipo,
    f.taller_id,
    f.inventario_id,
    f.nombre,
    f.zona,
    f.producto,
    f.descripcion,
    f.categoria,
    f.cantidad,
    f.unidad,
    f.precio_usd,
    f.tiempo_hrs,
    f.distancia_km,
    f.hits AS coincidencias,
    ROUND(
      CASE WHEN (SELECT n FROM total) = 0 THEN 0
           ELSE f.hits::NUMERIC / (SELECT n FROM total) END
      * 100
      - COALESCE(f.distancia_km, 0) * 0.05
      - COALESCE(f.precio_usd, 0) * 0.001,
      2
    ) AS relevancia
  FROM filtrado f
  ORDER BY
    relevancia DESC,
    f.hits DESC,
    f.distancia_km ASC NULLS LAST,
    f.precio_usd ASC NULLS LAST
  LIMIT GREATEST(COALESCE(p_limite, 20), 1);
$$;

GRANT EXECUTE ON FUNCTION public.buscar_proveedores(TEXT, NUMERIC, NUMERIC, INT, TEXT, NUMERIC, NUMERIC)
  TO anon, authenticated, service_role;

COMMIT;
