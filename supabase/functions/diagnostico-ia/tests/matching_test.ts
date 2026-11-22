import { assert, assertEquals } from "@std/assert";
import { construirContextoMatching, resolverMatching } from "../core/index.ts";
import { normalizar } from "../shared/index.ts";
import { CANDIDATOS_DEMO, ORDEN_DEMO } from "./fixtures.ts";

const TEXTO_DEMO = normalizar(
  `${ORDEN_DEMO.descripcion_falla} ${ORDEN_DEMO.ubicacion_planta} ${ORDEN_DEMO.planta_nombre}`,
);

Deno.test("selecciona el caso base del demo sin IA", () => {
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, TEXTO_DEMO);

  assertEquals(contexto.sugerencia, {
    taller_id: "a0000000-0000-4000-8000-000000000001",
    flete_id: "b0000000-0000-4000-8000-000000000001",
    galpon_id: null,
    tecnico_id: "d0000000-0000-4000-8000-000000000001",
  });

  const matching = resolverMatching(contexto, {});

  assert(matching);
  assertEquals(matching.taller.nombre, "Metalmecánica Carabobo C.A.");
  assertEquals(matching.flete?.codigo_unidad, "ARC-402");
  assertEquals(matching.tecnico?.nombre, "Carlos Mendoza");
  assertEquals(matching.galpon, null);
  assertEquals(matching.requiere_cross_docking, false);
  assertEquals(matching.requiere_tecnico_planta, true);
});

Deno.test("descarta IDs inventados por la IA y usa el fallback", () => {
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, TEXTO_DEMO);
  const matching = resolverMatching(contexto, {
    tallerId: "taller-inventado",
    fleteId: "flete-inventado",
    tecnicoId: "tecnico-inventado",
  });

  assert(matching);
  assertEquals(matching.taller.id, contexto.sugerencia.taller_id);
  assertEquals(matching.flete?.id, contexto.sugerencia.flete_id);
  assertEquals(matching.tecnico?.id, contexto.sugerencia.tecnico_id);
});

Deno.test("respeta una seleccion valida de Gemini", () => {
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, TEXTO_DEMO);
  const matching = resolverMatching(contexto, {
    tallerId: "a0000000-0000-4000-8000-000000000003",
    fleteId: "b0000000-0000-4000-8000-000000000002",
    galponId: "c0000000-0000-4000-8000-000000000001",
    tecnicoId: "d0000000-0000-4000-8000-000000000002",
    requiereCrossDocking: true,
    requiereTecnicoPlanta: true,
  });

  assert(matching);
  assertEquals(matching.taller.id, "a0000000-0000-4000-8000-000000000003");
  assertEquals(matching.flete?.id, "b0000000-0000-4000-8000-000000000002");
  assertEquals(matching.galpon?.id, "c0000000-0000-4000-8000-000000000001");
  assertEquals(matching.tecnico?.id, "d0000000-0000-4000-8000-000000000002");
  assertEquals(matching.requiere_cross_docking, true);
});

Deno.test("detecta cross-docking en el texto cuando no hay IA", () => {
  const texto = normalizar(
    "La carga requiere cross-docking y galpón pulmón antes de despachar.",
  );
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, texto);
  const matching = resolverMatching(contexto, {});

  assert(matching);
  assertEquals(matching.galpon?.funcion, "cross_docking");
  assertEquals(matching.requiere_cross_docking, true);
});

Deno.test("puede omitir tecnico y galpon cuando la IA lo indica", () => {
  const contexto = construirContextoMatching(CANDIDATOS_DEMO, TEXTO_DEMO);
  const matching = resolverMatching(contexto, {
    requiereCrossDocking: false,
    requiereTecnicoPlanta: false,
  });

  assert(matching);
  assertEquals(matching.galpon, null);
  assertEquals(matching.tecnico, null);
  assertEquals(matching.requiere_tecnico_planta, false);
});

Deno.test("devuelve null si no hay talleres", () => {
  const contexto = construirContextoMatching(
    { ...CANDIDATOS_DEMO, talleres: [] },
    TEXTO_DEMO,
  );

  assertEquals(resolverMatching(contexto, {}), null);
});
