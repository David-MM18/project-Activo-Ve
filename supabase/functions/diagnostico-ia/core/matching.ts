/**
 * Motor deterministico de matching.
 *
 * Se usa de dos formas:
 *  1. Genera el ranking y la sugerencia que recibe Gemini.
 *  2. Es el fallback completo si Gemini no esta disponible o devuelve IDs
 *     invalidos.
 */

import {
  contieneRaiz,
  detectarCrossDocking,
  normalizar,
  numero,
} from "../shared/index.ts";
import type {
  Candidatos,
  CandidatosRankeados,
  ContextoMatching,
  Flete,
  Galpon,
  MatchingRespuesta,
  MatchingSeleccionado,
  PreferenciasIA,
  SugerenciaMatching,
  Taller,
  Tecnico,
} from "../types.ts";

type ConId = { id: string };

export function ordenarPorPuntaje<T>(
  items: T[],
  puntaje: (item: T) => number,
): T[] {
  return [...items].sort((a, b) => puntaje(b) - puntaje(a));
}

export function puntuarTaller(taller: Taller, textoOrden: string): number {
  let score = 0;

  for (const proceso of taller.procesos) {
    if (contieneRaiz(textoOrden, proceso)) score += 45;
  }

  for (const material of taller.materiales_maneja) {
    if (contieneRaiz(textoOrden, material)) {
      score += 35;
      continue;
    }

    const tokens = normalizar(material)
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 4);

    if (tokens.some((token) => textoOrden.includes(token))) score += 14;
  }

  // Menor tiempo y tarifa desempatan sin dominar la especialidad tecnica.
  score += Math.max(0, 28 - numero(taller.tiempo_fabricacion_hrs) * 1.1);
  score += Math.max(0, 18 - numero(taller.tarifa_estimada_usd) / 100);

  return score;
}

export function puntuarFlete(flete: Flete, textoOrden: string): number {
  const ruta = normalizar(flete.ruta_corredor);
  let score = 0;

  const vaDeCaracasAValencia = textoOrden.includes("caracas") &&
    textoOrden.includes("valencia") &&
    ruta.includes("caracas") &&
    ruta.includes("valencia") &&
    ruta.indexOf("caracas") < ruta.indexOf("valencia");

  if (vaDeCaracasAValencia) score += 100;

  if (
    textoOrden.includes("puerto cabello") &&
    ruta.includes("puerto cabello") &&
    ruta.includes("valencia")
  ) {
    score += 90;
  }

  if (ruta.includes("valencia")) score += 20;

  score += numero(flete.espacio_disponible_pct) * 0.35;

  const regular = numero(flete.tarifa_regular_usd);
  const retorno = numero(flete.tarifa_retorno_usd);
  if (regular > 0) {
    score += Math.max(0, (regular - retorno) / regular) * 30;
  }

  const cicloLogistico = numero(flete.eta_horas) +
    numero(flete.eta_retorno_horas);
  score += Math.max(0, 12 - cicloLogistico * 2);

  const capacidad = normalizar(flete.tipo_unidad);
  if (capacidad.includes("24t") || capacidad.includes("30t")) score += 6;

  return score;
}

export function puntuarTecnico(tecnico: Tecnico, textoOrden: string): number {
  const perfil = normalizar(`${tecnico.especialidad} ${tecnico.certificacion}`);
  const palabrasClave = [
    "montaje",
    "eje",
    "reductor",
    "alineacion",
    "linea",
    "puesta en marcha",
    "mecanica rotativa",
  ];

  let score = 0;

  for (const palabra of palabrasClave) {
    if (contieneRaiz(textoOrden, palabra) && perfil.includes(palabra)) {
      score += 25;
    }
  }

  if (contieneRaiz(textoOrden, "montaje") && perfil.includes("montaje")) {
    score += 20;
  }

  return score;
}

export function puntuarGalpon(galpon: Galpon, crossDocking: boolean): number {
  let score = numero(galpon.capacidad_disponible_m2) / 100;

  if (crossDocking && galpon.funcion === "cross_docking") score += 100;
  if (!crossDocking && galpon.funcion === "consolidacion_carga") score += 20;

  return score;
}

function rankingInicial(
  candidatos: Candidatos,
  textoOrden: string,
  crossDockingHeuristico: boolean,
): CandidatosRankeados {
  return {
    talleres: ordenarPorPuntaje(
      candidatos.talleres,
      (taller) => puntuarTaller(taller, textoOrden),
    ),
    fletes: ordenarPorPuntaje(
      candidatos.fletes,
      (flete) => puntuarFlete(flete, textoOrden),
    ),
    galpones: ordenarPorPuntaje(
      candidatos.galpones,
      (galpon) => puntuarGalpon(galpon, crossDockingHeuristico),
    ),
    tecnicos: ordenarPorPuntaje(
      candidatos.tecnicos,
      (tecnico) => puntuarTecnico(tecnico, textoOrden),
    ),
  };
}

export function construirContextoMatching(
  candidatos: Candidatos,
  textoOrden: string,
): ContextoMatching {
  const textoNormalizado = normalizar(textoOrden);
  const crossDockingHeuristico = detectarCrossDocking(textoNormalizado);
  const ranking = rankingInicial(
    candidatos,
    textoNormalizado,
    crossDockingHeuristico,
  );

  const sugerencia: SugerenciaMatching = {
    taller_id: ranking.talleres[0]?.id ?? null,
    flete_id: ranking.fletes[0]?.id ?? null,
    galpon_id: crossDockingHeuristico ? ranking.galpones[0]?.id ?? null : null,
    tecnico_id: ranking.tecnicos[0]?.id ?? null,
  };

  return {
    candidatos,
    ranking,
    sugerencia,
    crossDockingHeuristico,
  };
}

function preferenciaId(valor: unknown): string | null | undefined {
  if (typeof valor !== "string") return undefined;
  return valor.trim() || null;
}

export function preferenciasDesdeIA(
  datos: Record<string, unknown> | null,
): PreferenciasIA {
  if (!datos) return {};

  return {
    tallerId: preferenciaId(datos.taller_id),
    fleteId: preferenciaId(datos.flete_id),
    galponId: preferenciaId(datos.galpon_id),
    tecnicoId: preferenciaId(datos.tecnico_id),
    requiereCrossDocking: typeof datos.requiere_cross_docking === "boolean"
      ? datos.requiere_cross_docking
      : undefined,
    requiereTecnicoPlanta: typeof datos.requiere_tecnico_planta === "boolean"
      ? datos.requiere_tecnico_planta
      : undefined,
  };
}

function buscarPorId<T extends ConId>(
  items: T[],
  id: string | null | undefined,
): T | null {
  if (!id) return null;
  return items.find((item) => item.id === id) ?? null;
}

function elegirConFallback<T extends ConId>(
  items: T[],
  id: string | null | undefined,
): T | null {
  return buscarPorId(items, id) ?? items[0] ?? null;
}

export function resolverMatching(
  contexto: ContextoMatching,
  preferencias: PreferenciasIA,
): MatchingSeleccionado | null {
  const taller = elegirConFallback(
    contexto.ranking.talleres,
    preferencias.tallerId,
  );

  if (!taller) return null;

  const flete = elegirConFallback(
    contexto.ranking.fletes,
    preferencias.fleteId,
  );

  const crossDockingSolicitado = preferencias.requiereCrossDocking ??
    contexto.crossDockingHeuristico;

  const galponesCrossDocking = ordenarPorPuntaje(
    contexto.candidatos.galpones,
    (galpon) => puntuarGalpon(galpon, true),
  );

  const galpon = crossDockingSolicitado
    ? elegirConFallback(galponesCrossDocking, preferencias.galponId)
    : null;

  const tecnicoSolicitado = preferencias.requiereTecnicoPlanta !== false;
  const tecnico = tecnicoSolicitado
    ? elegirConFallback(contexto.ranking.tecnicos, preferencias.tecnicoId)
    : null;

  return {
    taller,
    flete,
    galpon,
    tecnico,
    requiere_cross_docking: Boolean(galpon),
    requiere_tecnico_planta: Boolean(tecnico),
  };
}

export function matchingARespuesta(
  matching: MatchingSeleccionado,
): MatchingRespuesta {
  return {
    taller: {
      id: matching.taller.id,
      nombre: matching.taller.nombre,
      zona_industrial: matching.taller.zona_industrial,
      tiempo_fabricacion_hrs: matching.taller.tiempo_fabricacion_hrs,
      tarifa_estimada_usd: matching.taller.tarifa_estimada_usd,
    },
    flete: matching.flete
      ? {
        id: matching.flete.id,
        codigo_unidad: matching.flete.codigo_unidad,
        empresa_transporte: matching.flete.empresa_transporte,
        ruta_corredor: matching.flete.ruta_corredor,
        tarifa_regular_usd: matching.flete.tarifa_regular_usd,
        tarifa_retorno_usd: matching.flete.tarifa_retorno_usd,
        tarifa_base_usd: matching.flete.tarifa_base_usd,
        tarifa_hora_usd: matching.flete.tarifa_hora_usd,
        eta_horas: matching.flete.eta_horas,
        eta_retorno_horas: matching.flete.eta_retorno_horas,
      }
      : null,
    galpon: matching.galpon
      ? {
        id: matching.galpon.id,
        nombre: matching.galpon.nombre,
        funcion: matching.galpon.funcion,
        sector_valencia: matching.galpon.sector_valencia,
      }
      : null,
    tecnico: matching.tecnico
      ? {
        id: matching.tecnico.id,
        nombre: matching.tecnico.nombre,
        especialidad: matching.tecnico.especialidad,
        certificacion: matching.tecnico.certificacion,
      }
      : null,
  };
}
