import { numero, redondear } from "../shared/index.ts";
import type { Economia, Flete, OrdenAnalisis, Taller } from "../types.ts";

export const FORMULA_ECONOMICA =
  "costo_parada_hora * horas_parada_evitadas - costo_parada_hora * (eta_ida_taller + tiempo_fabricacion + eta_retorno_empresa) - (tarifa_base + tarifa_hora * (eta_ida_taller + eta_retorno_empresa)) - tarifa_taller";

/**
 * Calcula el impacto economico del ciclo logistico completo:
 *
 *   ida al taller -> fabricacion -> retorno a la planta solicitante
 *
 * `horas_parada_evitadas` representa el escenario base sin plataforma. La
 * planta sigue detenida durante el ciclo, por eso esas horas se descuentan.
 * No se recortan a cero: un ciclo mas largo que la linea base debe reflejarse
 * como impacto negativo.
 *
 * El costo logístico se calcula con la formula de Uber:
 *
 *   costo_logistica = tarifa_base + tarifa_hora * (eta_ida + eta_retorno)
 *
 * y se descuenta del impacto (es un costo real, no un ahorro plano).
 */
export function calcularEconomia(
  orden: OrdenAnalisis,
  taller: Taller | null,
  flete: Flete | null,
): Economia {
  const costoHora = numero(orden.costo_parada_hora_usd);
  const horasBase = numero(orden.horas_parada_evitadas);
  const etaIda = flete ? numero(flete.eta_horas) : 0;
  const tiempoFabricacion = taller ? numero(taller.tiempo_fabricacion_hrs) : 0;
  const etaRetorno = flete ? numero(flete.eta_retorno_horas) : 0;
  const ciclo = etaIda + tiempoFabricacion + etaRetorno;

  const valorParada = costoHora * horasBase;
  const costoParadaCiclo = costoHora * ciclo;

  const costoLogistica = flete
    ? numero(flete.tarifa_base_usd) +
      numero(flete.tarifa_hora_usd) * (etaIda + etaRetorno)
    : 0;

  const costoFabricacion = taller ? numero(taller.tarifa_estimada_usd) : 0;

  return {
    eta_ida_taller_hrs: redondear(etaIda),
    tiempo_fabricacion_hrs: redondear(tiempoFabricacion),
    eta_retorno_empresa_hrs: redondear(etaRetorno),
    tiempo_total_ciclo_hrs: redondear(ciclo),
    horas_parada_evitadas: redondear(horasBase),
    horas_parada_netas: redondear(horasBase - ciclo),
    valor_parada_evitada_usd: redondear(valorParada),
    costo_parada_ciclo_usd: redondear(costoParadaCiclo),
    costo_logistica_usd: redondear(costoLogistica),
    costo_fabricacion_usd: redondear(costoFabricacion),
    impacto_neto_usd: redondear(
      valorParada - costoParadaCiclo - costoLogistica - costoFabricacion,
    ),
    formula: FORMULA_ECONOMICA,
  };
}
