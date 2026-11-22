-- ============================================================
-- Activo VE - Búsqueda de proveedores por relevancia del problema
-- El cálculo (relevancia, distancia y precio) vive en la base de datos.
-- Siempre devuelve las mejores opciones disponibles, ordenadas.
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.distancia_km(
  lat1 NUMERIC, lng1 NUMERIC, lat2 NUMERIC, lng2 NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN NULL
    ELSE ROUND((2 * 6371 * asin(sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2)
      + cos(radians(lat1)) * cos(radians(lat2))
        * power(sin(radians(lng2 - lng1) / 2), 2)
    )))::NUMERIC, 2)
  END;
$$;

CREATE OR REPLACE FUNCTION public.buscar_proveedores(
  p_consulta TEXT,
  p_planta_lat NUMERIC,
  p_planta_lng NUMERIC,
  p_limite INT DEFAULT 20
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
      FROM regexp_split_to_table(lower(COALESCE(p_consulta, '')), '[^a-záéíóúñ0-9]+') AS t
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
      lower(concat_ws(' ', i.producto, i.descripcion, t.nombre, t.zona_industrial,
        array_to_string(t.procesos, ' '), array_to_string(t.materiales_maneja, ' '))) AS texto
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
      lower(concat_ws(' ', t.nombre, t.zona_industrial,
        array_to_string(t.procesos, ' '), array_to_string(t.materiales_maneja, ' '))) AS texto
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
  )
  SELECT
    p.tipo,
    p.taller_id,
    p.inventario_id,
    p.nombre,
    p.zona,
    p.producto,
    p.descripcion,
    p.categoria,
    p.cantidad,
    p.unidad,
    p.precio_usd,
    p.tiempo_hrs,
    p.distancia_km,
    p.hits AS coincidencias,
    ROUND(
      CASE WHEN (SELECT n FROM total) = 0 THEN 0
           ELSE p.hits::NUMERIC / (SELECT n FROM total) END
      * 100
      - COALESCE(p.distancia_km, 0) * 0.05
      - COALESCE(p.precio_usd, 0) * 0.001,
      2
    ) AS relevancia
  FROM puntuado p
  ORDER BY
    relevancia DESC,
    p.hits DESC,
    p.distancia_km ASC NULLS LAST,
    p.precio_usd ASC NULLS LAST
  LIMIT GREATEST(COALESCE(p_limite, 20), 1);
$$;

GRANT EXECUTE ON FUNCTION public.buscar_proveedores(TEXT, NUMERIC, NUMERIC, INT)
  TO anon, authenticated, service_role;

COMMIT;
