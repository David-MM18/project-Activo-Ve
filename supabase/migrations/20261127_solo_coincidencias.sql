-- ============================================================
-- Activo VE - Búsqueda: solo coincidencias reales.
-- Corrige dos fallos: (1) palabras cortas coincidían dentro de otras
-- (p. ej. "red" dentro de otra palabra) y (2) se mostraban proveedores
-- sin ninguna coincidencia cuando la consulta no existía en el catálogo.
-- Reemplaza buscar_proveedores de 20261125 (misma firma).
-- ============================================================

BEGIN;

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
      (SELECT COUNT(*)::INT FROM tokens k WHERE todo.texto ~ ('(^|[^a-z0-9])' || k.t || '([^a-z0-9]|$)')) AS hits
    FROM todo
  ),
  filtrado AS (
    SELECT p.*
      FROM puntuado p
     WHERE p.hits > 0
       AND (p_tipo IS NULL OR p_tipo = 'ambos' OR p.tipo = p_tipo)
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
