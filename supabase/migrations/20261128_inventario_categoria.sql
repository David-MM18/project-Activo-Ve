-- ============================================================
-- Activo VE - Inventario del taller: categoría y unidad de medida.
-- Las unidades válidas se limitan a piezas, metros, pulgadas y kilos.
-- ============================================================

BEGIN;

ALTER TABLE public.inventario_talleres
  ADD COLUMN IF NOT EXISTS categoria TEXT NOT NULL DEFAULT 'General';

-- Primero normaliza filas de demostración con unidades antiguas.
UPDATE public.inventario_talleres SET unidad = 'piezas' WHERE unidad IN ('und.', 'bloques');
UPDATE public.inventario_talleres SET unidad = 'metros' WHERE unidad = 'm';
UPDATE public.inventario_talleres SET unidad = 'piezas' WHERE unidad NOT IN ('piezas', 'metros', 'pulgadas', 'kilos');

ALTER TABLE public.inventario_talleres
  DROP CONSTRAINT IF EXISTS inventario_unidad_valida;
ALTER TABLE public.inventario_talleres
  ADD CONSTRAINT inventario_unidad_valida
  CHECK (unidad IN ('piezas', 'metros', 'pulgadas', 'kilos'));

COMMIT;
