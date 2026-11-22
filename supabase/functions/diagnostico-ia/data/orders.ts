import { numero, texto } from "../shared/index.ts";
import { HttpError } from "../shared/http.ts";
import type {
  DiagnosticoPersistido,
  MatchingSeleccionado,
  OrdenAnalisis,
  OrdenRow,
} from "../types.ts";
import type { ClienteSupabase } from "./client.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class PersistenciaMatchingError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "PersistenciaMatchingError";
    this.code = code;
  }
}

function ordenDesdePayload(
  body: Record<string, unknown>,
): OrdenAnalisis | null {
  const descripcion = typeof body.descripcion_falla === "string"
    ? body.descripcion_falla.trim()
    : "";

  if (!descripcion) return null;

  const costoParada = numero(body.costo_parada_hora_usd);
  const horasEvitadas = numero(body.horas_parada_evitadas);

  return {
    id: null,
    codigo_orden: texto(body.codigo_orden, "AD-HOC"),
    planta_nombre: texto(body.planta_nombre, "Planta sin identificar"),
    ubicacion_planta: texto(
      body.ubicacion_planta,
      "Zona Industrial de Valencia",
    ),
    descripcion_falla: descripcion,
    costo_parada_hora_usd: costoParada > 0 ? costoParada : 1500,
    horas_parada_evitadas: horasEvitadas > 0 ? horasEvitadas : 48,
    estado: "abierta",
  };
}

export async function cargarOrden(
  client: ClienteSupabase,
  body: Record<string, unknown>,
): Promise<OrdenAnalisis | null> {
  const ordenId = typeof body.orden_id === "string" ? body.orden_id : "";
  const codigo = typeof body.codigo_orden === "string"
    ? body.codigo_orden.trim()
    : "";

  if (ordenId && !UUID_RE.test(ordenId)) {
    throw new HttpError(400, "orden_id no es un UUID valido.");
  }

  if (!ordenId && !codigo) return ordenDesdePayload(body);

  let query = client.from("ordenes_criticas").select("*");
  query = ordenId ? query.eq("id", ordenId) : query.eq("codigo_orden", codigo);

  const { data: rawData, error } = await query.maybeSingle();

  if (error) {
    throw new Error(`Error consultando la orden: ${error.message}`);
  }
  if (!rawData) {
    throw new HttpError(404, "La orden indicada no existe.");
  }

  const data = rawData as OrdenRow;

  return {
    id: data.id,
    codigo_orden: data.codigo_orden,
    planta_nombre: data.planta_nombre,
    ubicacion_planta: data.ubicacion_planta,
    descripcion_falla: data.descripcion_falla,
    costo_parada_hora_usd: numero(data.costo_parada_hora_usd),
    horas_parada_evitadas: numero(data.horas_parada_evitadas),
    estado: data.estado,
  };
}

export interface AsignarMatchingInput {
  ordenId: string;
  matching: MatchingSeleccionado;
  diagnostico: DiagnosticoPersistido;
}

interface RpcResultado {
  data: unknown;
  error: { message: string; code?: string } | null;
}

type ClienteRpc = {
  rpc: (
    nombre: string,
    parametros: Record<string, unknown>,
  ) => Promise<RpcResultado>;
};

export async function asignarMatching(
  client: ClienteSupabase,
  input: AsignarMatchingInput,
): Promise<Record<string, unknown> | null> {
  const { ordenId, matching, diagnostico } = input;
  const rpcClient = client as unknown as ClienteRpc;

  const { data, error } = await rpcClient.rpc("asignar_matching_orden", {
    p_orden_id: ordenId,
    p_taller_id: matching.taller.id,
    p_flete_id: matching.flete?.id ?? null,
    p_galpon_id: matching.galpon?.id ?? null,
    p_tecnico_id: matching.tecnico?.id ?? null,
    p_diagnostico: diagnostico,
    p_requiere_cross_docking: matching.requiere_cross_docking,
    p_requiere_tecnico_planta: matching.requiere_tecnico_planta,
  });

  if (error) {
    throw new PersistenciaMatchingError(error.message, error.code);
  }

  return data as Record<string, unknown> | null;
}
