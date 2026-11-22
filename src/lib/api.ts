import { anonKey, functionUrl, getSupabase } from "./supabase";
import type { Provider } from "./data";

export { isSupabaseConfigured } from "./supabase";

// ---------------------------------------------------------------------------
// Tipos del backend de la plataforma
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
// Lectura de datos de la plataforma (vacío si no hay conexión)
// ---------------------------------------------------------------------------

export async function fetchTalleres(): Promise<TallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.from("talleres").select("*").eq("disponible", true).limit(30);
  if (error) throw new Error(`talleres: ${error.message}`);
  return (data ?? []) as TallerRow[];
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

/**
 * Publica una ruta de retorno. El servidor toma la capacidad del vehículo del
 * perfil del transportista; la pantalla nunca envía peso ni datos personales.
 */
export interface PublicarRutaInput {
  perfilId: string;
  empresa: string;
  tipoUnidad: string;
  origenNombre: string;
  destinoNombre: string;
  origen: { lat: number; lng: number };
  destino: { lat: number; lng: number };
  salida: string;
  tarifaHoraUsd: number;
  etaIdaHoras: number;
  etaRetornoHoras: number;
}

export async function publicarRutaTransportista(input: PublicarRutaInput): Promise<{ flete_id: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma para publicar la ruta.");
  const { data, error } = await sb.rpc("publicar_ruta_transportista", {
    p_perfil_id: input.perfilId,
    p_empresa: input.empresa.trim(),
    p_tipo_unidad: input.tipoUnidad,
    p_origen_nombre: input.origenNombre.trim(),
    p_destino_nombre: input.destinoNombre.trim(),
    p_origen_lat: input.origen.lat,
    p_origen_lng: input.origen.lng,
    p_destino_lat: input.destino.lat,
    p_destino_lng: input.destino.lng,
    p_salida: new Date(input.salida).toISOString(),
    p_tarifa_hora_usd: input.tarifaHoraUsd,
    p_eta_ida_horas: input.etaIdaHoras,
    p_eta_retorno_horas: input.etaRetornoHoras,
  });
  if (error) throw new Error(error.message);
  return data as { flete_id: string };
}

/** Ficha de taller de la cuenta iniciada (talleres.perfil_id). */
export async function fetchTallerDeSesion(perfilId: string): Promise<TallerRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.from("talleres").select("*").eq("perfil_id", perfilId).maybeSingle();
  if (error) throw new Error(`talleres: ${error.message}`);
  return (data as TallerRow | null) ?? null;
}

/** Parámetros de cobro (IVA, comisiones) editables en la tabla configuracion_plataforma. */
export async function fetchConfiguracionCobros(): Promise<Record<string, number>> {
  const sb = getSupabase();
  if (!sb) return {};
  const { data, error } = await sb.from("configuracion_plataforma").select("clave,valor");
  if (error) throw new Error(`configuracion_plataforma: ${error.message}`);
  return Object.fromEntries(
    ((data ?? []) as { clave: string; valor: number | string }[]).map((row) => [row.clave, Number(row.valor)]),
  );
}

export interface CobroRow {
  id: string;
  envio_id: string;
  solicitud_id: string | null;
  subtotal_usd: number;
  iva_pct: number;
  iva_usd: number;
  total_pagar_usd: number;
  comision_proveedor_usd: number;
  neto_proveedor_usd: number;
  neto_transportista_usd: number;
  estado: "pendiente" | "pagado";
}

export async function fetchCobros(): Promise<CobroRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.from("cobros").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(`cobros: ${error.message}`);
  return (data ?? []) as CobroRow[];
}

export async function pagarCobro(cobroId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.rpc("pagar_cobro", { p_cobro_id: cobroId });
  if (error) throw new Error(error.message);
}

export interface BusquedaProveedor {
  tipo: "stock" | "fabricacion";
  taller_id: string;
  inventario_id: string | null;
  nombre: string;
  zona: string;
  producto: string | null;
  descripcion: string | null;
  categoria: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_usd: number;
  tiempo_hrs: number | null;
  distancia_km: number | null;
  coincidencias: number;
  relevancia: number;
}

export interface ResultadoBusqueda {
  origen: "gemini" | "reglas";
  criterios: {
    palabras_clave: string[];
    tipo: "stock" | "fabricacion" | "ambos";
    precio_maximo_usd: number | null;
    distancia_maxima_km: number | null;
    orden: "relevancia" | "precio" | "cercania";
  };
  proveedores: Provider[];
  mejor: { indice: number; razon: string } | null;
}

/**
 * Busca proveedores. La IA propone los criterios y la base los aplica con
 * relevancia, distancia y precio (función buscar-proveedores).
 */
export async function buscarProveedoresIA(
  consulta: string,
  planta: { latitud: number; longitud: number },
): Promise<ResultadoBusqueda> {
  const url = functionUrl("buscar-proveedores");
  const key = anonKey();
  if (!url || !key) throw new Error("Falta la configuración de conexión con la plataforma.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      consulta,
      planta_latitud: planta.latitud,
      planta_longitud: planta.longitud,
    }),
  });
  const data = (await res.json()) as {
    ok: boolean;
    message?: string;
    origen?: "gemini" | "reglas";
    criterios?: ResultadoBusqueda["criterios"];
    resultados?: BusquedaProveedor[];
    mejor?: { indice: number; razon: string } | null;
  };
  if (!res.ok || !data.ok) throw new Error(data.message ?? "No se pudo realizar la búsqueda.");
  const rows = data.resultados ?? [];
  const proveedores: Provider[] = rows.map((row) => {
    const isStock = row.tipo === "stock";
    return {
      id: isStock ? `stock-${row.inventario_id}` : `fabricacion-${row.taller_id}`,
      tallerId: row.taller_id,
      inventarioId: row.inventario_id ?? undefined,
      name: row.nombre,
      zone: row.zona,
      distance: row.distancia_km != null ? `${row.distancia_km} km` : "",
      eta: isStock ? "Disponible en inventario" : `${row.tiempo_hrs ?? "—"} h`,
      kind: isStock ? "express" : "fabricacion",
      detail: isStock
        ? `${row.producto ?? "Producto"}${row.descripcion ? ` · ${row.descripcion}` : ""}`
        : `Procesos: ${row.categoria ?? "—"} · ${row.descripcion ?? ""}`,
      priceUsd: Number(row.precio_usd),
      availableQty: row.cantidad != null ? Number(row.cantidad) : undefined,
      relevance: Number(row.relevancia),
      matches: row.coincidencias,
      unit: row.unidad ?? undefined,
      category: row.categoria ?? undefined,
    };
  });
  return {
    origen: data.origen ?? "reglas",
    criterios: data.criterios ?? {
      palabras_clave: [],
      tipo: "ambos",
      precio_maximo_usd: null,
      distancia_maxima_km: null,
      orden: "relevancia",
    },
    proveedores,
    mejor: data.mejor ?? null,
  };
}

/** Cuenta nueva: la contraseña se cifra en la base; nunca se guarda en texto. */
export interface RegistroInput {
  rol: "comprador" | "vendedor" | "transportista";
  nombre: string;
  correo: string;
  password: string;
  documento: string;
  telefono: string | null;
  datos: Record<string, unknown>;
  latitud: number | null;
  longitud: number | null;
  direccion: string;
}

export async function registrarCuenta(input: RegistroInput): Promise<{
  perfil_id: string;
  rol: RegistroInput["rol"];
  nombre: string;
}> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { data, error } = await sb.rpc("registrar_perfil", {
    p_rol: input.rol,
    p_nombre: input.nombre,
    p_correo: input.correo,
    p_password: input.password,
    p_documento: input.documento,
    p_telefono: input.telefono,
    p_datos: input.datos,
    p_latitud: input.latitud,
    p_longitud: input.longitud,
    p_direccion: input.direccion,
  });
  if (error) throw new Error(error.message);
  return data as { perfil_id: string; rol: RegistroInput["rol"]; nombre: string };
}

export async function iniciarSesionCuenta(
  correo: string,
  password: string,
): Promise<{ perfil_id: string; rol: RegistroInput["rol"]; nombre: string; correo: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { data, error } = await sb.rpc("iniciar_sesion", {
    p_correo: correo,
    p_password: password,
  });
  if (error) throw new Error(error.message);
  return data as { perfil_id: string; rol: RegistroInput["rol"]; nombre: string; correo: string };
}

export async function fetchPlantaDeSesion(perfilId: string): Promise<PlantaRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("plantas")
    .select("id,nombre,direccion,latitud,longitud,correo_contacto,telegram_chat_id")
    .eq("perfil_id", perfilId)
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
  if (!sb) throw new Error("No hay conexión con la plataforma para enviar la solicitud.");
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
  if (!sb) throw new Error("No hay conexión con la plataforma.");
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
  if (!sb) throw new Error("No hay conexión con la plataforma.");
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
  if (!sb) throw new Error("No hay conexión con la plataforma.");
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
  if (!sb) throw new Error("No hay conexión con la plataforma.");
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
    throw new Error("Falta la configuración de conexión con la plataforma.");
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
