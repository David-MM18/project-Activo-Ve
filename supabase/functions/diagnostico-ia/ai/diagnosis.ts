/**
 * Conversion de la respuesta de Gemini a un diagnostico tipado.
 * Toda salida de IA pasa por esta capa antes de persistirse.
 */

import { normalizar, recortar, texto } from "../shared/index.ts";
import type {
  DiagnosticoIA,
  MatchingSeleccionado,
  OrdenAnalisis,
  Severidad,
} from "../types.ts";

const SEVERIDADES = new Set<Severidad>([
  "critica",
  "alta",
  "media",
  "baja",
]);

function construirJustificacionMatching(
  matching: MatchingSeleccionado,
): string {
  const recursos = [
    `taller ${matching.taller.nombre}`,
    matching.flete
      ? `flete ${matching.flete.codigo_unidad} (${matching.flete.ruta_corredor})`
      : null,
    matching.galpon ? `galpon ${matching.galpon.nombre}` : null,
    matching.tecnico ? `tecnico ${matching.tecnico.nombre}` : null,
  ].filter(Boolean);

  return `Se propone ${
    recursos.join(", ")
  } por compatibilidad tecnica, ruta y costo.`;
}

export function crearDiagnosticoFallback(
  orden: OrdenAnalisis,
  matching: MatchingSeleccionado,
): DiagnosticoIA {
  const descripcion = normalizar(orden.descripcion_falla);
  const esReductor = descripcion.includes("reductor") ||
    descripcion.includes("eje");

  const causaProbable = esReductor
    ? "Fractura por fatiga del eje o desalineacion del conjunto reductor; se requiere inspeccion dimensional y reemplazo de la pieza."
    : "Falla mecanica critica que requiere inspeccion en planta y fabricacion o suministro urgente del componente.";

  const acciones = esReductor
    ? [
      "Bloquear la linea y aislar el reductor para evitar danos mayores.",
      "Medir el eje y verificar tolerancias contra plano o muestra fisica.",
      "Confirmar bloque de acero y ruta de despacho hacia el taller.",
      "Reservar tecnico para montaje y alineacion en planta.",
    ]
    : [
      "Bloquear y aislar el equipo afectado para contener el riesgo.",
      "Levantar mediciones y validar el alcance de la reparacion.",
      "Confirmar disponibilidad de material y ruta hacia el taller.",
      "Coordinar la intervencion tecnica en planta.",
    ];

  return {
    resumen: `Parada critica en ${orden.planta_nombre}: ${
      recortar(orden.descripcion_falla, 180)
    }`,
    severidad: orden.costo_parada_hora_usd >= 1000 || esReductor
      ? "critica"
      : "alta",
    causa_probable: causaProbable,
    acciones_inmediatas: acciones,
    requiere_cross_docking: matching.requiere_cross_docking,
    requiere_tecnico_planta: matching.requiere_tecnico_planta,
    justificacion_tecnica: esReductor
      ? "El reemplazo oportuno del componente evita una parada prolongada de la linea de empaque."
      : "La reparacion coordinada evita escalar la falla y reduce el tiempo de parada de la planta.",
    taller_id: matching.taller.id,
    flete_id: matching.flete?.id ?? null,
    galpon_id: matching.galpon?.id ?? null,
    tecnico_id: matching.tecnico?.id ?? null,
    justificacion_matching: construirJustificacionMatching(matching),
  };
}

function normalizarSeveridad(
  valor: unknown,
  fallback: Severidad,
): Severidad {
  if (typeof valor !== "string") return fallback;
  const normalizada = valor.toLowerCase() as Severidad;
  return SEVERIDADES.has(normalizada) ? normalizada : fallback;
}

function normalizarAcciones(
  valor: unknown,
  fallback: string[],
): string[] {
  if (!Array.isArray(valor)) return fallback;

  const acciones = valor
    .filter((accion): accion is string => typeof accion === "string")
    .map((accion) => accion.trim())
    .filter(Boolean)
    .slice(0, 5);

  return acciones.length >= 2 ? acciones : fallback;
}

export function combinarDiagnostico(
  orden: OrdenAnalisis,
  datosIA: Record<string, unknown> | null,
  matching: MatchingSeleccionado,
): DiagnosticoIA {
  const fallback = crearDiagnosticoFallback(orden, matching);

  if (!datosIA) return fallback;

  return {
    resumen: texto(datosIA.resumen, fallback.resumen),
    severidad: normalizarSeveridad(datosIA.severidad, fallback.severidad),
    causa_probable: texto(
      datosIA.causa_probable,
      fallback.causa_probable,
    ),
    acciones_inmediatas: normalizarAcciones(
      datosIA.acciones_inmediatas,
      fallback.acciones_inmediatas,
    ),
    requiere_cross_docking: matching.requiere_cross_docking,
    requiere_tecnico_planta: matching.requiere_tecnico_planta,
    justificacion_tecnica: texto(
      datosIA.justificacion_tecnica,
      fallback.justificacion_tecnica,
    ),
    taller_id: matching.taller.id,
    flete_id: matching.flete?.id ?? null,
    galpon_id: matching.galpon?.id ?? null,
    tecnico_id: matching.tecnico?.id ?? null,
    justificacion_matching: texto(
      datosIA.justificacion_matching,
      fallback.justificacion_matching,
    ),
  };
}
