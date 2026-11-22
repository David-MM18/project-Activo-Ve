/**
 * Contratos de dominio compartidos por la Edge Function.
 * No contienen logica ni acceso a red/base de datos.
 */

export interface Taller {
  id: string;
  nombre: string;
  zona_industrial: string;
  procesos: string[];
  materiales_maneja: string[];
  tiempo_fabricacion_hrs: number;
  tarifa_estimada_usd: number;
  disponible: boolean;
}

export interface Flete {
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

export interface Galpon {
  id: string;
  nombre: string;
  sector_valencia: string;
  funcion: string;
  capacidad_disponible_m2: number;
  disponible: boolean;
}

export interface Tecnico {
  id: string;
  nombre: string;
  especialidad: string;
  certificacion: string;
  disponible: boolean;
}

export interface Candidatos {
  talleres: Taller[];
  fletes: Flete[];
  galpones: Galpon[];
  tecnicos: Tecnico[];
}

export interface CandidatosRankeados {
  talleres: Taller[];
  fletes: Flete[];
  galpones: Galpon[];
  tecnicos: Tecnico[];
}

export interface OrdenAnalisis {
  id: string | null;
  codigo_orden: string;
  planta_nombre: string;
  ubicacion_planta: string;
  descripcion_falla: string;
  costo_parada_hora_usd: number;
  horas_parada_evitadas: number;
  estado: string;
}

export interface OrdenRow {
  id: string;
  codigo_orden: string;
  planta_nombre: string;
  ubicacion_planta: string;
  descripcion_falla: string;
  costo_parada_hora_usd: number | string;
  horas_parada_evitadas: number | string;
  estado: string;
}

export type Severidad = "critica" | "alta" | "media" | "baja";
export type OrigenDiagnostico = "gemini" | "heuristica";

export interface DiagnosticoIA {
  resumen: string;
  severidad: Severidad;
  causa_probable: string;
  acciones_inmediatas: string[];
  requiere_cross_docking: boolean;
  requiere_tecnico_planta: boolean;
  justificacion_tecnica: string;
  taller_id: string | null;
  flete_id: string | null;
  galpon_id: string | null;
  tecnico_id: string | null;
  justificacion_matching: string;
}

export interface Economia {
  eta_ida_taller_hrs: number;
  tiempo_fabricacion_hrs: number;
  eta_retorno_empresa_hrs: number;
  tiempo_total_ciclo_hrs: number;
  horas_parada_evitadas: number;
  horas_parada_netas: number;
  valor_parada_evitada_usd: number;
  costo_parada_ciclo_usd: number;
  costo_logistica_usd: number;
  costo_fabricacion_usd: number;
  impacto_neto_usd: number;
  formula: string;
}

export interface SugerenciaMatching {
  taller_id: string | null;
  flete_id: string | null;
  galpon_id: string | null;
  tecnico_id: string | null;
}

export interface PreferenciasIA {
  tallerId?: string | null;
  fleteId?: string | null;
  galponId?: string | null;
  tecnicoId?: string | null;
  requiereCrossDocking?: boolean;
  requiereTecnicoPlanta?: boolean;
}

export interface ContextoMatching {
  candidatos: Candidatos;
  ranking: CandidatosRankeados;
  sugerencia: SugerenciaMatching;
  crossDockingHeuristico: boolean;
}

export interface MatchingSeleccionado {
  taller: Taller;
  flete: Flete | null;
  galpon: Galpon | null;
  tecnico: Tecnico | null;
  requiere_cross_docking: boolean;
  requiere_tecnico_planta: boolean;
}

export interface MatchingRespuesta {
  taller: {
    id: string;
    nombre: string;
    zona_industrial: string;
    tiempo_fabricacion_hrs: number;
    tarifa_estimada_usd: number;
  };
  flete: {
    id: string;
    codigo_unidad: string;
    empresa_transporte: string;
    ruta_corredor: string;
    tarifa_regular_usd: number;
    tarifa_retorno_usd: number;
    tarifa_base_usd: number;
    tarifa_hora_usd: number;
    eta_horas: number;
    eta_retorno_horas: number;
  } | null;
  galpon: {
    id: string;
    nombre: string;
    funcion: string;
    sector_valencia: string;
  } | null;
  tecnico: {
    id: string;
    nombre: string;
    especialidad: string;
    certificacion: string;
  } | null;
}

export interface ResultadoIA {
  datos: Record<string, unknown>;
  modelo: string;
}

export interface DiagnosticoPersistido extends DiagnosticoIA {
  matching: MatchingRespuesta;
  economia: Economia;
  ia: {
    proveedor: OrigenDiagnostico;
    modelo: string;
  };
  generado_en: string;
}

export interface ResultadoProceso {
  ok: true;
  orden_id: string | null;
  codigo_orden: string;
  persistida: boolean;
  estado_orden: string;
  origen: OrigenDiagnostico;
  modelo: string;
  recomendacion: {
    diagnostico: DiagnosticoIA;
    matching: MatchingRespuesta;
    economia: Economia;
  };
  diagnostico_ia: DiagnosticoPersistido;
}
