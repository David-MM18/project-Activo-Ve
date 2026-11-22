import { assertEquals } from "@std/assert";
import { calcularEconomia, FORMULA_ECONOMICA } from "../core/index.ts";
import { CANDIDATOS_DEMO, ORDEN_DEMO } from "./fixtures.ts";

Deno.test("calcula el impacto con ida, fabricacion y retorno", () => {
  const economia = calcularEconomia(
    ORDEN_DEMO,
    CANDIDATOS_DEMO.talleres[0],
    CANDIDATOS_DEMO.fletes[0],
  );

  assertEquals(economia, {
    eta_ida_taller_hrs: 2.5,
    tiempo_fabricacion_hrs: 18,
    eta_retorno_empresa_hrs: 2.5,
    tiempo_total_ciclo_hrs: 23,
    horas_parada_evitadas: 48,
    horas_parada_netas: 25,
    valor_parada_evitada_usd: 72000,
    costo_parada_ciclo_usd: 34500,
    costo_logistica_usd: 550,
    costo_fabricacion_usd: 950,
    impacto_neto_usd: 36000,
    formula: FORMULA_ECONOMICA,
  });
});

Deno.test("sin unidad de flete el ciclo solo incluye fabricacion", () => {
  const economia = calcularEconomia(
    ORDEN_DEMO,
    CANDIDATOS_DEMO.talleres[0],
    null,
  );

  assertEquals(economia.eta_ida_taller_hrs, 0);
  assertEquals(economia.eta_retorno_empresa_hrs, 0);
  assertEquals(economia.tiempo_total_ciclo_hrs, 18);
  assertEquals(economia.costo_logistica_usd, 0);
  assertEquals(economia.impacto_neto_usd, 44050);
});

Deno.test("refleja impacto negativo si el ciclo supera la linea base", () => {
  const economia = calcularEconomia(
    { ...ORDEN_DEMO, horas_parada_evitadas: 12 },
    CANDIDATOS_DEMO.talleres[0],
    CANDIDATOS_DEMO.fletes[0],
  );

  assertEquals(economia.horas_parada_netas, -11);
  assertEquals(economia.impacto_neto_usd, -18000);
});
