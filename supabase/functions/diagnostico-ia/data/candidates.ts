import type { Candidatos, Flete, Galpon, Taller, Tecnico } from "../types.ts";
import type { ClienteSupabase } from "./client.ts";

/**
 * Carga solo recursos disponibles. El service_role evita que RLS limite el
 * matching interno de la Edge Function.
 */
export async function cargarCandidatos(
  client: ClienteSupabase,
): Promise<Candidatos> {
  const [talleresRes, fletesRes, galponesRes, tecnicosRes] = await Promise.all([
    client.from("talleres").select("*").eq("disponible", true).limit(30),
    client
      .from("fletes_retorno")
      .select("*")
      .eq("estado", "en_ruta")
      .gt("espacio_disponible_pct", 0)
      .limit(30),
    client
      .from("galpones_pulmon")
      .select("*")
      .eq("disponible", true)
      .limit(20),
    client
      .from("tecnicos_certificados")
      .select("*")
      .eq("disponible", true)
      .limit(30),
  ]);

  for (
    const resultado of [
      talleresRes,
      fletesRes,
      galponesRes,
      tecnicosRes,
    ]
  ) {
    if (resultado.error) {
      throw new Error(
        `Error consultando candidatos: ${resultado.error.message}`,
      );
    }
  }

  return {
    talleres: (talleresRes.data ?? []) as Taller[],
    fletes: (fletesRes.data ?? []) as Flete[],
    galpones: (galponesRes.data ?? []) as Galpon[],
    tecnicos: (tecnicosRes.data ?? []) as Tecnico[],
  };
}
