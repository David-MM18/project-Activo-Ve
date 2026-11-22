import { assert, assertEquals } from "@std/assert";
import { combinarDiagnostico } from "../ai/index.ts";
import { construirContextoMatching, resolverMatching } from "../core/index.ts";
import { normalizar } from "../shared/index.ts";
import { CANDIDATOS_DEMO, ORDEN_DEMO } from "./fixtures.ts";

const TEXTO_DEMO = normalizar(
  `${ORDEN_DEMO.descripcion_falla} ${ORDEN_DEMO.ubicacion_planta} ${ORDEN_DEMO.planta_nombre}`,
);

function matchingDemo() {
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, TEXTO_DEMO);
  const matching = resolverMatching(contexto, {});
  assert(matching);
  return matching;
}

Deno.test("normaliza la severidad y conserva el matching validado", () => {
  const matching = matchingDemo();
  const diagnostico = combinarDiagnostico(
    ORDEN_DEMO,
    {
      resumen: "Falla critica en el reductor.",
      severidad: "urgentisima",
      acciones_inmediatas: ["Aislar la linea.", "Medir el eje."],
      justificacion_matching: "El taller puede fabricar la pieza en 18 horas.",
    },
    matching,
  );

  assertEquals(diagnostico.severidad, "critica");
  assertEquals(diagnostico.taller_id, matching.taller.id);
  assertEquals(diagnostico.flete_id, matching.flete?.id);
  assertEquals(diagnostico.tecnico_id, matching.tecnico?.id);
  assertEquals(diagnostico.acciones_inmediatas.length, 2);
});

Deno.test("usa diagnostico heuristico si Gemini devuelve null", () => {
  const matching = matchingDemo();
  const diagnostico = combinarDiagnostico(ORDEN_DEMO, null, matching);

  assertEquals(diagnostico.severidad, "critica");
  assert(diagnostico.causa_probable.includes("Fractura"));
  assertEquals(diagnostico.requiere_tecnico_planta, true);
});
