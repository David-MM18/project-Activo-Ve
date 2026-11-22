import { anonKey, functionUrl, getSupabase } from "./supabase";
import type { Provider } from "./data";

export { isSupabaseConfigured } from "./supabase";

// ---------------------------------------------------------------------------
// Tipos mínimos del backend (supabase/functions/diagnostico-ia)
// ---------------------------------------------------------------------------

export interface TallerRow {
  id: string;
  nombre: string;
  zona_industrial: string;
  procesos: string[];
  materiales_maneja: string[];
  tiempo_fabricacion_hrs: number;
  tarifa_estimada_usd: number;
  disponible: boolean;
  latitud: number | null;
  longitud: number | null;
  correo_contacto: string | null;
  telegram_chat_id: string | null;
}

export interface PlantaRow {
  id: string;
  nombre: string;
  direccion: string;
  latitud: number | null;
  longitud: number | null;
  correo_contacto: string | null;
  telegram_chat_id: string | null;
}

export interface InventarioTallerRow {
  id: string;
  taller_id: string;
  producto: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
  precio_usd: number;
  disponible: boolean;
}

export interface FleteRow {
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
  salida_estimada?: string | null;
  origen_nombre?: string | null;
  destino_nombre?: string | null;
  origen_latitud?: number | null;
  origen_longitud?: number | null;
  destino_latitud?: number | null;
  destino_longitud?: number | null;
  carga_maxima_kg?: number | null;
  carga_actual_kg?: number | null;
  carga_disponible_kg?: number | null;
}

export interface OrdenRow {
  id: string;
  codigo_orden: string;
  planta_id?: string | null;
  planta_nombre: string;
  ubicacion_planta: string;
  planta_latitud?: number | null;
  planta_longitud?: number | null;
  descripcion_falla: string;
  costo_parada_hora_usd: number;
  horas_parada_evitadas: number;
  estado: string;
}

/** Fila de `v_ordenes_operativas`: orden + taller + flete + técnico (relaciones). */
export interface OrdenOperativa {
  id: string;
  codigo_orden: string;
  planta_id: string | null;
  planta_nombre: string;
  ubicacion_planta: string;
  planta_latitud: number | null;
  planta_longitud: number | null;
  descripcion_falla: string;
  tipo_solicitud: string;
  severidad: string;
  urgencia: string;
  plazo_maximo_hrs: number;
  costo_parada_hora_usd: number;
  horas_parada_evitadas: number;
  estado: string;
  taller_nombre: string | null;
  taller_zona: string | null;
  taller_tiempo_hrs: number | null;
  taller_tarifa_usd: number | null;
  flete_codigo: string | null;
  flete_ruta: string | null;
  flete_eta_ida_taller_hrs: number | null;
  flete_eta_retorno_empresa_hrs: number | null;
  tecnico_nombre: string | null;
  tecnico_especialidad: string | null;
  tiempo_total_ciclo_hrs: number | null;
  valor_parada_evitada_usd: number | null;
  costo_logistica_usd: number | null;
  costo_fabricacion_usd: number | null;
  impacto_neto_usd: number | null;
}

export interface SolicitudCotizacion {
  id: string;
  orden_id: string;
  taller_id: string;
  estado: "solicitada" | "presupuesto_enviado" | "aceptada" | "rechazada" | "cancelada";
  tipo_proveedor: "stock" | "fabricacion";
  producto_solicitado: string;
  mensaje_inicial: string;
  precio_ofertado_usd: number | null;
  plazo_ofertado_hrs: number | null;
  canal_preferido: string;
  aviso_estado: string;
  created_at: string;
  orden?: OrdenRow;
  taller?: TallerRow & { id: string };
}

export interface ChatMessage {
  id: string;
  solicitud_id: string;
  remitente_rol: "planta" | "vendedor" | "sistema";
  remitente_nombre: string;
  contenido: string;
  created_at: string;
}

export interface ShipmentRow {
  id: string;
  orden_id: string;
  solicitud_id: string | null;
  flete_id: string | null;
  origen_nombre: string;
  destino_nombre: string;
  origen_latitud: number;
  origen_longitud: number;
  destino_latitud: number;
  destino_longitud: number;
  ruta_geojson: [number, number][] | null;
  distancia_km: number | null;
  duracion_minutos: number | null;
  estado: "preparando" | "en_camino" | "entregado" | "cancelado";
  posicion_latitud: number | null;
  posicion_longitud: number | null;
  simulacion_inicio: string | null;
  created_at: string;
}

export interface CrearSolicitudInput {
  plantaId: string;
  tallerId: string;
  inventarioId: string | null;
  descripcion: string;
  tipoProveedor: "stock" | "fabricacion";
  urgencia: string;
  severidad: string;
  plazoMaximoHoras: number;
  plantaLatitud: number | null;
  plantaLongitud: number | null;
  ubicacionPlanta: string;
}

export interface CrearSolicitudResultado {
  ok: boolean;
  orden_id: string;
  codigo_orden: string;
  solicitud_id: string;
  taller_id: string;
  taller_nombre: string;
  aviso_estado: string;
}

export interface DiagnosticoResultado {
  ok: boolean;
  codigo_orden: string;
  origen: string;
  recomendacion: {
    diagnostico: {
      resumen: string;
      severidad: string;
      causa_probable: string;
      justificacion_tecnica: string;
    };
    matching: {
      taller: {
        nombre: string;
        zona_industrial: string;
        tiempo_fabricacion_hrs: number;
        tarifa_estimada_usd: number;
      } | null;
      flete: {
        codigo_unidad: string;
        empresa_transporte: string;
        ruta_corredor: string;
        tarifa_base_usd: number;
        tarifa_hora_usd: number;
        eta_horas: number;
        eta_retorno_horas: number;
      } | null;
      tecnico: { nombre: string; especialidad: string } | null;
    };
    economia: {
      eta_ida_taller_hrs: number;
      tiempo_fabricacion_hrs: number;
      eta_retorno_empresa_hrs: number;
      tiempo_total_ciclo_hrs: number;
      valor_parada_evitada_usd: number;
      costo_logistica_usd: number;
      costo_fabricacion_usd: number;
      impacto_neto_usd: number;
      formula: string;
    };
  };
}

// ---------------------------------------------------------------------------
// Lectura de recursos desde Supabase (devuelve [] si no está configurado)
// ---------------------------------------------------------------------------

export async function fetchTalleres(): Promise<TallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.from("talleres").select("*").eq("disponible", true).limit(30);
  if (error) throw new Error(`talleres: ${error.message}`);
  return (data ?? []) as TallerRow[];
}

function normalizarBusqueda(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function puntosCoincidentes(query: string, text: string): number {
  const queryTokens = normalizarBusqueda(query)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2);
  const normalizedText = normalizarBusqueda(text);
  return queryTokens.reduce((score, token) => score + (normalizedText.includes(token) ? 1 : 0), 0);
}

/** Proveedores reales del catálogo: stock del inventario + talleres de fabricación. */
export async function buscarProveedores(descripcion: string): Promise<Provider[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const [inventoryResult, workshopsResult] = await Promise.all([
    sb
      .from("inventario_talleres")
      .select("id,taller_id,producto,descripcion,cantidad,unidad,precio_usd,disponible")
      .eq("disponible", true)
      .gt("cantidad", 0),
    sb
      .from("talleres")
      .select(
        "id,nombre,zona_industrial,procesos,materiales_maneja,tiempo_fabricacion_hrs,tarifa_estimada_usd,disponible,latitud,longitud,correo_contacto,telegram_chat_id",
      )
      .eq("disponible", true),
  ]);
  if (inventoryResult.error)
    throw new Error(`inventario_talleres: ${inventoryResult.error.message}`);
  if (workshopsResult.error) throw new Error(`talleres: ${workshopsResult.error.message}`);

  const inventory = (inventoryResult.data ?? []) as InventarioTallerRow[];
  const workshops = (workshopsResult.data ?? []) as TallerRow[];
  const workshopById = new Map(workshops.map((row) => [row.id, row]));
  const query = descripcion.trim();

  const stockProviders: Provider[] = [];
  for (const item of inventory) {
    const workshop = workshopById.get(item.taller_id);
    if (!workshop || workshop.latitud == null || workshop.longitud == null) continue;
    const text = `${item.producto} ${item.descripcion} ${workshop.procesos.join(" ")} ${workshop.materiales_maneja.join(" ")}`;
    const relevance = puntosCoincidentes(query, text);
    if (relevance > 0 || !query) {
      stockProviders.push({
        id: item.id,
        tallerId: workshop.id,
        inventarioId: item.id,
        name: workshop.nombre,
        zone: workshop.zona_industrial,
        distance: "",
        eta: "Disponible en inventario",
        kind: "express" as const,
        detail: `${item.producto} · ${item.cantidad} ${item.unidad} disponibles`,
        priceUsd: item.precio_usd,
        availableQty: item.cantidad,
        lat: workshop.latitud,
        lng: workshop.longitud,
        relevance,
      });
    }
  }
  stockProviders.sort((a, b) => b.relevance - a.relevance || a.priceUsd - b.priceUsd);

  const fabricationProviders: Provider[] = [];
  for (const workshop of workshops) {
    if (workshop.latitud == null || workshop.longitud == null) continue;
    const text = `${workshop.nombre} ${workshop.zona_industrial} ${workshop.procesos.join(" ")} ${workshop.materiales_maneja.join(" ")}`;
    const relevance = puntosCoincidentes(query, text);
    if (relevance > 0 || !query) {
      fabricationProviders.push({
        id: `fabricacion-${workshop.id}`,
        tallerId: workshop.id,
        name: workshop.nombre,
        zone: workshop.zona_industrial,
        distance: "",
        eta: `${workshop.tiempo_fabricacion_hrs} h`,
        kind: "fabricacion" as const,
        detail: `Procesos: ${workshop.procesos.join(", ")} · Materiales: ${workshop.materiales_maneja.join(", ")}`,
        priceUsd: workshop.tarifa_estimada_usd,
        lat: workshop.latitud,
        lng: workshop.longitud,
        relevance,
      });
    }
  }
  fabricationProviders.sort((a, b) => b.relevance - a.relevance || a.priceUsd - b.priceUsd);

  return [...stockProviders, ...fabricationProviders];
}

export async function fetchFletes(includeReserved = false): Promise<FleteRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb.from("fletes_retorno").select("*").limit(30);
  if (!includeReserved) query = query.eq("estado", "en_ruta");
  const { data, error } = await query;
  if (error) throw new Error(`fletes_retorno: ${error.message}`);
  return (data ?? []) as FleteRow[];
}

export interface PublicarFleteInput {
  codigoUnidad: string;
  transportista: string;
  tipoUnidad: string;
  origenNombre: string;
  destinoNombre: string;
  origenLatitud: number;
  origenLongitud: number;
  destinoLatitud: number;
  destinoLongitud: number;
  salidaEstimada: string;
  cargaMaximaKg: number;
  cargaActualKg: number;
  cargaDisponibleKg: number;
  tarifaRegularUsd: number;
  tarifaRetornoUsd: number;
  tarifaBaseUsd: number;
  tarifaHoraUsd: number;
  etaIdaHoras: number;
  etaRetornoHoras: number;
}

export async function publicarFleteRetorno(input: PublicarFleteInput): Promise<FleteRow> {
  const sb = getSupabase();
  if (!sb) throw new Error("Conecta Supabase antes de publicar una ruta.");
  const percentage = Math.max(1, Math.min(100, Math.round(
    (input.cargaDisponibleKg / input.cargaMaximaKg) * 100,
  )));
  const { data, error } = await sb
    .from("fletes_retorno")
    .insert({
      codigo_unidad: input.codigoUnidad.trim(),
      empresa_transporte: input.transportista.trim(),
      tipo_unidad: input.tipoUnidad.trim(),
      ruta_corredor: `${input.origenNombre.trim()} -> ${input.destinoNombre.trim()}`,
      espacio_disponible_pct: percentage,
      tarifa_regular_usd: input.tarifaRegularUsd,
      tarifa_retorno_usd: input.tarifaRetornoUsd,
      tarifa_base_usd: input.tarifaBaseUsd,
      tarifa_hora_usd: input.tarifaHoraUsd,
      eta_horas: input.etaIdaHoras,
      eta_retorno_horas: input.etaRetornoHoras,
      estado: "en_ruta",
      salida_estimada: input.salidaEstimada,
      origen_nombre: input.origenNombre.trim(),
      destino_nombre: input.destinoNombre.trim(),
      origen_latitud: input.origenLatitud,
      origen_longitud: input.origenLongitud,
      destino_latitud: input.destinoLatitud,
      destino_longitud: input.destinoLongitud,
      carga_maxima_kg: input.cargaMaximaKg,
      carga_actual_kg: input.cargaActualKg,
      carga_disponible_kg: input.cargaDisponibleKg,
    })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo publicar el transporte: ${error.message}`);
  return data as FleteRow;
}

export async function fetchOrdenes(): Promise<OrdenRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("ordenes_criticas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(`ordenes_criticas: ${error.message}`);
  return (data ?? []) as OrdenRow[];
}

export async function fetchOrdenesOperativas(): Promise<OrdenOperativa[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("v_ordenes_operativas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(`v_ordenes_operativas: ${error.message}`);
  return (data ?? []) as OrdenOperativa[];
}

export async function fetchPlantaDemo(): Promise<PlantaRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("plantas")
    .select("id,nombre,direccion,latitud,longitud,correo_contacto,telegram_chat_id")
    .eq("rif", "J-00000000-1")
    .maybeSingle();
  if (error) throw new Error(`plantas: ${error.message}`);
  return (data as PlantaRow | null) ?? null;
}

export async function fetchNotificacionesVendedor(tallerId: string) {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("notificaciones")
    .select("*")
    .eq("destinatario_rol", "vendedor")
    .eq("destino", tallerId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`notificaciones: ${error.message}`);
  return data ?? [];
}

export async function fetchInventarioDisponible(): Promise<InventarioTallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("inventario_talleres")
    .select("id,taller_id,producto,descripcion,cantidad,unidad,precio_usd,disponible")
    .eq("disponible", true)
    .gt("cantidad", 0)
    .limit(100);
  if (error) throw new Error(`inventario_talleres: ${error.message}`);
  return (data ?? []) as InventarioTallerRow[];
}

export async function fetchInventarioTaller(tallerId: string): Promise<InventarioTallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("inventario_talleres")
    .select("id,taller_id,producto,descripcion,cantidad,unidad,precio_usd,disponible")
    .eq("taller_id", tallerId)
    .order("producto");
  if (error) throw new Error(`inventario_talleres: ${error.message}`);
  return (data ?? []) as InventarioTallerRow[];
}

export async function fetchSolicitudesCotizacion(
  filter: { tallerId?: string; ordenId?: string } = {},
): Promise<SolicitudCotizacion[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb
    .from("solicitudes_cotizacion")
    .select("*,orden:ordenes_criticas(*),taller:talleres(*)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (filter.tallerId) query = query.eq("taller_id", filter.tallerId);
  if (filter.ordenId) query = query.eq("orden_id", filter.ordenId);
  const { data, error } = await query;
  if (error) throw new Error(`solicitudes_cotizacion: ${error.message}`);
  return (data ?? []) as unknown as SolicitudCotizacion[];
}

export async function crearSolicitudPresupuesto(
  input: CrearSolicitudInput,
): Promise<CrearSolicitudResultado> {
  const sb = getSupabase();
  if (!sb) throw new Error("Conecta Supabase para enviar una solicitud.");
  const { data, error } = await sb.rpc("crear_solicitud_presupuesto", {
    p_planta_id: input.plantaId,
    p_taller_id: input.tallerId,
    p_inventario_id: input.inventarioId,
    p_descripcion: input.descripcion,
    p_tipo_proveedor: input.tipoProveedor,
    p_urgencia: input.urgencia,
    p_severidad: input.severidad,
    p_plazo_maximo_hrs: input.plazoMaximoHoras,
    p_planta_latitud: input.plantaLatitud,
    p_planta_longitud: input.plantaLongitud,
    p_ubicacion_planta: input.ubicacionPlanta,
  });
  if (error) throw new Error(`No se pudo crear la solicitud: ${error.message}`);
  return data as CrearSolicitudResultado;
}

export async function fetchMensajesChat(solicitudId: string): Promise<ChatMessage[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("mensajes_chat")
    .select("*")
    .eq("solicitud_id", solicitudId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`mensajes_chat: ${error.message}`);
  return (data ?? []) as ChatMessage[];
}

export async function enviarMensajeChat(
  solicitudId: string,
  rol: "planta" | "vendedor",
  nombre: string,
  contenido: string,
): Promise<ChatMessage> {
  const sb = getSupabase();
  if (!sb) throw new Error("Chat no conectado.");
  const { data, error } = await sb
    .from("mensajes_chat")
    .insert({
      solicitud_id: solicitudId,
      remitente_rol: rol,
      remitente_nombre: nombre,
      contenido: contenido.trim(),
    })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo enviar el mensaje: ${error.message}`);
  return data as ChatMessage;
}

export async function responderPresupuesto(
  solicitudId: string,
  precioUsd: number,
  plazoHoras: number,
  nombreVendedor: string,
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase no está conectado.");
  const { error } = await sb
    .from("solicitudes_cotizacion")
    .update({
      estado: "presupuesto_enviado",
      precio_ofertado_usd: precioUsd,
      plazo_ofertado_hrs: plazoHoras,
      updated_at: new Date().toISOString(),
    })
    .eq("id", solicitudId);
  if (error) throw new Error(`No se pudo guardar el presupuesto: ${error.message}`);
  await enviarMensajeChat(
    solicitudId,
    "vendedor",
    nombreVendedor,
    `Presupuesto: $${precioUsd.toLocaleString("es-VE")} USD. Tiempo estimado: ${plazoHoras} horas.`,
  );
}

export async function aceptarPresupuesto(solicitudId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase no está conectado.");
  const { error } = await sb
    .from("solicitudes_cotizacion")
    .update({ estado: "aceptada", updated_at: new Date().toISOString() })
    .eq("id", solicitudId)
    .eq("estado", "presupuesto_enviado");
  if (error) throw new Error(`No se pudo aceptar el presupuesto: ${error.message}`);
}

export async function aceptarPresupuestoYCrearEnvio(input: {
  solicitudId: string;
  fleteId: string;
  ruta: [number, number][];
  distanciaKm: number;
  duracionMinutos: number;
}): Promise<{ envio_id: string; flete_codigo: string; estado_envio: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase no está conectado.");
  const { data, error } = await sb.rpc("aceptar_presupuesto_y_crear_envio", {
    p_solicitud_id: input.solicitudId,
    p_flete_id: input.fleteId,
    p_ruta_geojson: input.ruta,
    p_distancia_km: input.distanciaKm,
    p_duracion_minutos: input.duracionMinutos,
  });
  if (error) throw new Error(`No se pudo iniciar el envío: ${error.message}`);
  return data as { envio_id: string; flete_codigo: string; estado_envio: string };
}

export async function crearEnvio(
  input: Omit<
    ShipmentRow,
    | "id"
    | "created_at"
    | "updated_at"
    | "posicion_latitud"
    | "posicion_longitud"
    | "simulacion_inicio"
  >,
): Promise<ShipmentRow> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase no está conectado.");
  const { data, error } = await sb
    .from("envios")
    .insert({
      ...input,
      estado: "en_camino",
      simulacion_inicio: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo crear el envío: ${error.message}`);
  return data as ShipmentRow;
}

export async function fetchEnvios(ordenId?: string): Promise<ShipmentRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb.from("envios").select("*").order("created_at", { ascending: false }).limit(50);
  if (ordenId) query = query.eq("orden_id", ordenId);
  const { data, error } = await query;
  if (error) throw new Error(`envios: ${error.message}`);
  return (data ?? []) as ShipmentRow[];
}

// ---------------------------------------------------------------------------
// Diagnóstico de una orden crítica (Edge Function diagnostico-ia)
// ---------------------------------------------------------------------------

export interface DiagnosticoInput {
  descripcion_falla: string;
  planta_nombre?: string;
  ubicacion_planta?: string;
  costo_parada_hora_usd?: number;
  horas_parada_evitadas?: number;
  persistir?: boolean;
}

export async function diagnoseCriticalOrder(
  payload: DiagnosticoInput,
): Promise<DiagnosticoResultado> {
  const url = functionUrl("diagnostico-ia");
  const key = anonKey();
  if (!url || !key) {
    throw new Error(
      "Supabase no configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env",
    );
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`diagnostico-ia respondió ${res.status}: ${text}`);
  }

  return (await res.json()) as DiagnosticoResultado;
}
