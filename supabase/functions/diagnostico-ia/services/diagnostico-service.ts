/**
 * Orquestador del caso de uso. Es el unico modulo que coordina IA, dominio,
 * base de datos y reglas de persistencia.
 */

import {
  combinarDiagnostico,
  construirPrompt,
  generarDiagnosticoConGemini,
} from "../ai/index.ts";
import type { AppConfig } from "../config.ts";
import {
  calcularEconomia,
  construirContextoMatching,
  matchingARespuesta,
  preferenciasDesdeIA,
  resolverMatching,
} from "../core/index.ts";
import {
  asignarMatching,
  cargarCandidatos,
  cargarOrden,
  type ClienteSupabase,
  PersistenciaMatchingError,
} from "../data/index.ts";
import { HttpError } from "../shared/index.ts";
import type {
  DiagnosticoPersistido,
  OrigenDiagnostico,
  ResultadoProceso,
} from "../types.ts";

export interface DependenciasDiagnostico {
  client: ClienteSupabase;
  config: AppConfig;
}

function estadoPersistido(
  ordenPersistida: Record<string, unknown> | null,
  fallback: string,
): string {
  return typeof ordenPersistida?.estado === "string"
    ? ordenPersistida.estado
    : fallback;
}

function mapearErrorPersistencia(
  error: unknown,
): never {
  if (
    error instanceof PersistenciaMatchingError &&
    (error.code === "P0001" || error.code === "23514")
  ) {
    throw new HttpError(409, error.message);
  }

  if (
    error instanceof PersistenciaMatchingError &&
    error.code === "P0002"
  ) {
    throw new HttpError(404, error.message);
  }

  const mensaje = error instanceof Error ? error.message : String(error);
  throw new Error(`No se pudo guardar el matching: ${mensaje}`);
}

export async function procesarDiagnostico(
  body: Record<string, unknown>,
  deps: DependenciasDiagnostico,
): Promise<ResultadoProceso> {
  const { client, config } = deps;
  const orden = await cargarOrden(client, body);

  if (!orden) {
    throw new HttpError(
      400,
      "Envia orden_id, codigo_orden o descripcion_falla.",
    );
  }

  if (orden.id && orden.estado !== "abierta") {
    throw new HttpError(
      409,
      `La orden ${orden.codigo_orden} ya fue procesada (estado: ${orden.estado}).`,
    );
  }

  const candidatos = await cargarCandidatos(client);
  const textoOrden =
    `${orden.descripcion_falla} ${orden.ubicacion_planta} ${orden.planta_nombre}`;
  const contexto = construirContextoMatching(candidatos, textoOrden);

  const prompt = construirPrompt(
    orden,
    candidatos,
    contexto.sugerencia,
  );
  const resultadoIA = await generarDiagnosticoConGemini(prompt, config);
  const preferencias = preferenciasDesdeIA(resultadoIA?.datos ?? null);
  const matching = resolverMatching(contexto, preferencias);

  if (!matching) {
    throw new HttpError(
      409,
      "No hay talleres disponibles para asignar esta orden.",
    );
  }

  const diagnostico = combinarDiagnostico(
    orden,
    resultadoIA?.datos ?? null,
    matching,
  );
  const matchingRespuesta = matchingARespuesta(matching);
  const economia = calcularEconomia(orden, matching.taller, matching.flete);
  const origen: OrigenDiagnostico = resultadoIA ? "gemini" : "heuristica";
  const modelo = resultadoIA?.modelo ?? "reglas-deterministicas";
  const persistir = body.persistir !== false && orden.id !== null;

  const diagnosticoPersistido: DiagnosticoPersistido = {
    ...diagnostico,
    matching: matchingRespuesta,
    economia,
    ia: { proveedor: origen, modelo },
    generado_en: new Date().toISOString(),
  };

  let ordenPersistida: Record<string, unknown> | null = null;

  if (persistir && orden.id) {
    try {
      ordenPersistida = await asignarMatching(client, {
        ordenId: orden.id,
        matching,
        diagnostico: diagnosticoPersistido,
      });
    } catch (error) {
      mapearErrorPersistencia(error);
    }
  }

  return {
    ok: true,
    orden_id: orden.id,
    codigo_orden: orden.codigo_orden,
    persistida: persistir,
    estado_orden: estadoPersistido(ordenPersistida, orden.estado),
    origen,
    modelo,
    recomendacion: {
      diagnostico,
      matching: matchingRespuesta,
      economia,
    },
    diagnostico_ia: diagnosticoPersistido,
  };
}
