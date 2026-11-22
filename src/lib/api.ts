import { anonKey, functionUrl, getSupabase } from "./supabase";

export { isSupabaseConfigured } from "./supabase";

// ---------------------------------------------------------------------------
// Tipos mínimos del backend (supabase/functions/diagnostico-ia)
// ---------------------------------------------------------------------------

export interface TallerRow {
  id: string;
  nombre: string;
  zona_industrial: string;
  procesos: string[];
  materiales_maneja: string[];
  tiempo_fabricacion_hrs: number;
  tarifa_estimada_usd: number;
  disponible: boolean;
}

export interface FleteRow {
  id: string;
  codigo_unidad: string;
  empresa_transporte: string;
  tipo_unidad: string;
  ruta_corredor: string;
  espacio_disponible_pct: number;
  tarifa_regular_usd: number;
  tarifa_retorno_usd: number;
  tarifa_base_usd: number;
  tarifa_hora_usd: number;
  eta_horas: number;
  eta_retorno_horas: number;
  estado: string;
}

export interface OrdenRow {
  id: string;
  codigo_orden: string;
  planta_nombre: string;
  ubicacion_planta: string;
  descripcion_falla: string;
  costo_parada_hora_usd: number;
  horas_parada_evitadas: number;
  estado: string;
}

/** Fila de `v_ordenes_operativas`: orden + taller + flete + técnico (relaciones). */
export interface OrdenOperativa {
  id: string;
  codigo_orden: string;
  planta_nombre: string;
  ubicacion_planta: string;
  descripcion_falla: string;
  costo_parada_hora_usd: number;
  horas_parada_evitadas: number;
  estado: string;
  taller_nombre: string | null;
  taller_zona: string | null;
  taller_tiempo_hrs: number | null;
  taller_tarifa_usd: number | null;
  flete_codigo: string | null;
  flete_ruta: string | null;
  flete_eta_ida_taller_hrs: number | null;
  flete_eta_retorno_empresa_hrs: number | null;
  tecnico_nombre: string | null;
  tecnico_especialidad: string | null;
  tiempo_total_ciclo_hrs: number | null;
  valor_parada_evitada_usd: number | null;
  costo_logistica_usd: number | null;
  costo_fabricacion_usd: number | null;
  impacto_neto_usd: number | null;
}

export interface DiagnosticoResultado {
  ok: boolean;
  codigo_orden: string;
  origen: string;
  recomendacion: {
    diagnostico: {
      resumen: string;
      severidad: string;
      causa_probable: string;
      justificacion_tecnica: string;
    };
    matching: {
      taller: {
        nombre: string;
        zona_industrial: string;
        tiempo_fabricacion_hrs: number;
        tarifa_estimada_usd: number;
      } | null;
      flete: {
        codigo_unidad: string;
        empresa_transporte: string;
        ruta_corredor: string;
        tarifa_base_usd: number;
        tarifa_hora_usd: number;
        eta_horas: number;
        eta_retorno_horas: number;
      } | null;
      tecnico: { nombre: string; especialidad: string } | null;
    };
    economia: {
      eta_ida_taller_hrs: number;
      tiempo_fabricacion_hrs: number;
      eta_retorno_empresa_hrs: number;
      tiempo_total_ciclo_hrs: number;
      valor_parada_evitada_usd: number;
      costo_logistica_usd: number;
      costo_fabricacion_usd: number;
      impacto_neto_usd: number;
      formula: string;
    };
  };
}

// ---------------------------------------------------------------------------
// Lectura de recursos desde Supabase (devuelve [] si no está configurado)
// ---------------------------------------------------------------------------

export async function fetchTalleres(): Promise<TallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("talleres")
    .select("*")
    .eq("disponible", true)
    .limit(30);
  if (error) throw new Error(`talleres: ${error.message}`);
  return (data ?? []) as TallerRow[];
}

export async function fetchFletes(): Promise<FleteRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("fletes_retorno")
    .select("*")
    .eq("estado", "en_ruta")
    .limit(30);
  if (error) throw new Error(`fletes_retorno: ${error.message}`);
  return (data ?? []) as FleteRow[];
}

export async function fetchOrdenes(): Promise<OrdenRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("ordenes_criticas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(`ordenes_criticas: ${error.message}`);
  return (data ?? []) as OrdenRow[];
}

export async function fetchOrdenesOperativas(): Promise<OrdenOperativa[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("v_ordenes_operativas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(`v_ordenes_operativas: ${error.message}`);
  return (data ?? []) as OrdenOperativa[];
}

// ---------------------------------------------------------------------------
// Diagnóstico de una orden crítica (Edge Function diagnostico-ia)
// ---------------------------------------------------------------------------

export interface DiagnosticoInput {
  descripcion_falla: string;
  planta_nombre?: string;
  ubicacion_planta?: string;
  costo_parada_hora_usd?: number;
  horas_parada_evitadas?: number;
  persistir?: boolean;
}

export async function diagnoseCriticalOrder(
  payload: DiagnosticoInput,
): Promise<DiagnosticoResultado> {
  const url = functionUrl("diagnostico-ia");
  const key = anonKey();
  if (!url || !key) {
    throw new Error(
      "Supabase no configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env",
    );
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`diagnostico-ia respondió ${res.status}: ${text}`);
  }

  return (await res.json()) as DiagnosticoResultado;
}
