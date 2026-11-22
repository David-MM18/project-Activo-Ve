/**
 * Acceso a datos de la plataforma. Es la única capa que habla con Supabase desde la interfaz.
 *
 * Secciones (en orden de aparición):
 *  - Tipos de filas (TallerRow, FleteRow, OrdenOperativa, ShipmentRow, CobroRow...).
 *  - Lecturas: fetchTalleres, fetchFletes, fetchOrdenesOperativas, fetchEnvios, fetchCobros...
 *  - Búsqueda con criterios de IA: buscarProveedoresIA -> Edge Function buscar-proveedores.
 *  - Cuentas: registrarCuenta / iniciarSesionCuenta -> RPC registrar_perfil / iniciar_sesion.
 *  - Transporte: publicarRutaTransportista -> RPC publicar_ruta_transportista (la capacidad
 *    del vehículo la toma el servidor del perfil; nunca viaja desde la pantalla).
 *  - Solicitudes, chat y envíos: crearSolicitudPresupuesto, responderPresupuesto,
 *    aceptarPresupuestoYCrearEnvio (dispara el cobro en la base), enviarMensajeChat.
 *  - Cobros: fetchCobros, pagarCobro, fetchConfiguracionCobros (IVA y comisiones).
 *
 * Cada función devuelve datos vacíos si no hay conexión o lanza Error con un mensaje
 * para mostrar al usuario. Las tablas con datos sensibles (perfiles) no se leen desde aquí.
 */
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

/** Sede de planta (comprador) tal como la devuelve la base. */
export interface PlantaRow {
  id: string;
  nombre: string;
  direccion: string;
  latitud: number | null;
  longitud: number | null;
  correo_contacto: string | null;
  telegram_chat_id: string | null;
}

/** Producto del inventario de un taller. */
export interface InventarioTallerRow {
  id: string;
  taller_id: string;
  producto: string;
  categoria: string;
  descripcion: string;
  cantidad: number;
  unidad: string;
  precio_usd: number;
  disponible: boolean;
}

/** Ruta de retorno publicada por un transportista. */
export interface FleteRow {
  id: string;
  perfil_id?: string | null;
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

/** Orden de compra o de reparación, en la vista de planta. */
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

/** Solicitud de presupuesto entre una planta y un taller, con su oferta. */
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
  instalacion_ofrecida: boolean;
  instalacion_solicitada: boolean;
  contratista_nombre: string | null;
  contratista_especialidad: string | null;
  precio_instalacion_usd: number | null;
  canal_preferido: string;
  aviso_estado: string;
  created_at: string;
  orden?: OrdenRow;
  taller?: TallerRow & { id: string };
}

/** Mensaje del chat de una solicitud. */
export interface ChatMessage {
  id: string;
  solicitud_id: string;
  remitente_rol: "planta" | "vendedor" | "sistema";
  remitente_nombre: string;
  contenido: string;
  created_at: string;
}

/** Envío en curso o entregado, con su ruta y su estado. */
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
  entregado_en: string | null;
  created_at: string;
}

/** Datos para crear una solicitud con presupuesto. */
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

/** Identificadores creados al pedir un presupuesto. */
export interface CrearSolicitudResultado {
  ok: boolean;
  orden_id: string;
  codigo_orden: string;
  solicitud_id: string;
  taller_id: string;
  taller_nombre: string;
  aviso_estado: string;
}

export async function fetchTalleres(): Promise<TallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.from("talleres").select("*").eq("disponible", true).limit(30);
  if (error) throw new Error(`talleres: ${error.message}`);
  return (data ?? []) as TallerRow[];
}

/** Rutas de retorno disponibles. Con includeReserved también las ya asignadas. */
export async function fetchFletes(includeReserved = false): Promise<FleteRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb.from("fletes_retorno").select("*").limit(30);
  if (!includeReserved) query = query.eq("estado", "en_ruta");
  const { data, error } = await query;
  if (error) throw new Error(`fletes_retorno: ${error.message}`);
  return (data ?? []) as FleteRow[];
}

/** Órdenes con su estado operativo (vista v_ordenes_operativas). */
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
  /** No se envía: la empresa sale del registro del transportista en el servidor. */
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

/** Publica una ruta con horario y tarifa. La capacidad la toma el servidor del perfil. */
export async function publicarRutaTransportista(
  input: PublicarRutaInput,
): Promise<{ flete_id: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma para publicar la ruta.");
  const { data, error } = await sb.rpc("publicar_ruta_transportista", {
    p_perfil_id: input.perfilId,
    p_empresa: "",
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
  const { data, error } = await sb
    .from("talleres")
    .select("*")
    .eq("perfil_id", perfilId)
    .maybeSingle();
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
    ((data ?? []) as { clave: string; valor: number | string }[]).map((row) => [
      row.clave,
      Number(row.valor),
    ]),
  );
}

/** Cobro de una solicitud: desglose, IVA, comisiones y estado de pago. */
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
  instalacion_usd: number;
  recargo_instalacion_usd: number;
  costo_envio_usd: number;
  flete_id: string | null;
  estado: "pendiente" | "pagado";
}

/** Cobros visibles para la cuenta activa. */
export async function fetchCobros(): Promise<CobroRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("cobros")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`cobros: ${error.message}`);
  return (data ?? []) as CobroRow[];
}

/** Crea el cobro de una solicitud con presupuesto (total con IVA e instalación). */
export async function prepararPago(solicitudId: string): Promise<{ cobro_id: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { data, error } = await sb.rpc("preparar_pago", { p_solicitud_id: solicitudId });
  if (error) throw new Error(error.message);
  return data as { cobro_id: string };
}

/** Registra el pago de un cobro en la plataforma. Es simulado: no hay pasarela real. */
export async function pagarCobro(cobroId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.rpc("pagar_cobro", { p_cobro_id: cobroId });
  if (error) throw new Error(error.message);
}

/** Proveedor devuelto por la búsqueda, con su relevancia. */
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

/** Respuesta de la búsqueda: criterios, resultados y mejor opción. */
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
  /** Explicación para la planta cuando no hay proveedores (p. ej. fuera del catálogo industrial). */
  mensaje: string | null;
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
    mensaje?: string | null;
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
    mensaje: data.mensaje ?? null,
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

/** Crea la cuenta (la contraseña se cifra en la base) y devuelve su sesión. */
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

/** Comprueba correo y contraseña. Devuelve la cuenta o lanza un error. */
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

/** Ficha de planta de la cuenta activa, o null si no es planta. */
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

/** Inventario de un taller. */
export async function fetchInventarioTaller(tallerId: string): Promise<InventarioTallerRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("inventario_talleres")
    .select("id,taller_id,producto,categoria,descripcion,cantidad,unidad,precio_usd,disponible")
    .eq("taller_id", tallerId)
    .order("producto");
  if (error) throw new Error(`inventario_talleres: ${error.message}`);
  return (data ?? []) as InventarioTallerRow[];
}

/** Solicitudes de presupuesto visibles en el panel (planta o taller). */
export async function fetchSolicitudesCotizacion(
  filter: { tallerId?: string; ordenId?: string } = {},
): Promise<SolicitudCotizacion[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb
    .from("solicitudes_cotizacion")
    .select("*,orden:ordenes_criticas(*),taller:talleres(*)")
    // El último mensaje actualiza updated_at (trigger), así que lo más reciente va primero.
    .order("updated_at", { ascending: false })
    .limit(50);
  if (filter.tallerId) query = query.eq("taller_id", filter.tallerId);
  if (filter.ordenId) query = query.eq("orden_id", filter.ordenId);
  const { data, error } = await query;
  if (error) throw new Error(`solicitudes_cotizacion: ${error.message}`);
  return (data ?? []) as unknown as SolicitudCotizacion[];
}

/** Crea orden, solicitud, primer mensaje y aviso al taller (RPC). */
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

/** Mensajes del chat de una solicitud, en orden cronológico. */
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

/** Envía un mensaje al chat de una solicitud. */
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

/**
 * Instalación con contratista que ofrece el taller (opcional). No lleva precio: el cargo es el
 * recargo de la plataforma sobre el producto, que paga la planta si la incluye.
 */
export interface OfertaInstalacion {
  contratistaNombre: string;
  contratistaEspecialidad: string;
}

/**
 * Envía la oferta del taller: precio del repuesto, plazo y, si lo ofrece,
 * la instalación con su contratista. Deja un mensaje en el chat.
 */
export async function responderPresupuesto(
  solicitudId: string,
  precioUsd: number,
  plazoHoras: number,
  nombreVendedor: string,
  instalacion?: OfertaInstalacion | null,
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb
    .from("solicitudes_cotizacion")
    .update({
      estado: "presupuesto_enviado",
      precio_ofertado_usd: precioUsd,
      plazo_ofertado_hrs: plazoHoras,
      instalacion_ofrecida: Boolean(instalacion),
      instalacion_solicitada: false,
      contratista_nombre: instalacion?.contratistaNombre ?? null,
      contratista_especialidad: instalacion?.contratistaEspecialidad ?? null,
      precio_instalacion_usd: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", solicitudId);
  if (error) throw new Error(`No se pudo guardar el presupuesto: ${error.message}`);
  const texto = instalacion
    ? `Presupuesto: $${precioUsd.toLocaleString("es-VE")} USD · ${plazoHoras} horas. Ofrezco instalación con ${instalacion.contratistaNombre}; si la incluyes, la plataforma suma el recargo del producto.`
    : `Presupuesto: $${precioUsd.toLocaleString("es-VE")} USD. Tiempo estimado: ${plazoHoras} horas.`;
  await enviarMensajeChat(solicitudId, "vendedor", nombreVendedor, texto);
}

/** La planta decide si incluye la instalación ofrecida (función elegir_instalacion). */
export async function elegirInstalacion(solicitudId: string, solicitada: boolean): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.rpc("elegir_instalacion", {
    p_solicitud_id: solicitudId,
    p_solicitada: solicitada,
  });
  if (error) throw new Error(error.message);
}

/** Perfil propio de la cuenta, sin contraseña. */
export interface PerfilCuenta {
  perfil_id: string;
  rol: "comprador" | "vendedor" | "transportista";
  nombre: string;
  correo: string;
  documento: string;
  telefono: string | null;
  datos: Record<string, string | number | null>;
  creado: string;
}

export async function fetchPerfil(perfilId: string): Promise<PerfilCuenta | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("obtener_perfil", { p_perfil_id: perfilId });
  if (error) throw new Error(error.message);
  return (data as PerfilCuenta | null) ?? null;
}

export async function actualizarPerfil(
  perfilId: string,
  telefono: string,
  datos: Record<string, string | number>,
): Promise<PerfilCuenta> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { data, error } = await sb.rpc("actualizar_perfil", {
    p_perfil_id: perfilId,
    p_telefono: telefono,
    p_datos: datos,
  });
  if (error) throw new Error(error.message);
  return data as PerfilCuenta;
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

/** Envíos visibles para la cuenta. Con ordenId, solo los de esa orden. */
export async function fetchEnvios(ordenId?: string): Promise<ShipmentRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let query = sb.from("envios").select("*").order("created_at", { ascending: false }).limit(50);
  if (ordenId) query = query.eq("orden_id", ordenId);
  const { data, error } = await query;
  if (error) throw new Error(`envios: ${error.message}`);
  return (data ?? []) as ShipmentRow[];
}

/** Transportista asignado a un envío, sin capacidad ni documento (info_transportista_envio). */
export interface TransportistaEnvio {
  nombre: string;
  telefono: string | null;
  vehiculo: string | null;
  placa: string | null;
  carroceria: string | null;
}

/** Datos del transportista asignado al envío, o null si aún no tiene transporte. */
export async function fetchTransportistaDeEnvio(
  envioId: string,
): Promise<TransportistaEnvio | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("info_transportista_envio", { p_envio_id: envioId });
  if (error) throw new Error(error.message);
  return (data as TransportistaEnvio | null) ?? null;
}

/**
 * Código de entrega de un envío en camino (solo el transportista de esa ruta).
 * Cada llamada genera un código nuevo y el anterior deja de valer.
 */
export async function generarCodigoEntrega(
  envioId: string,
  fleteId: string,
): Promise<{ codigo: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { data, error } = await sb.rpc("generar_codigo_entrega", {
    p_envio_id: envioId,
    p_flete_id: fleteId,
  });
  if (error) throw new Error(error.message);
  return data as { codigo: string };
}

/** Confirma la entrega con el código del QR o el escrito a mano (confirmar_entrega). */
export async function confirmarEntrega(envioId: string, codigo: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.rpc("confirmar_entrega", { p_envio_id: envioId, p_codigo: codigo });
  if (error) throw new Error(error.message);
}

/** Proveedor guardado como favorito por una planta. */
export interface FavoritoRow {
  taller_id: string;
  creado_en: string;
  taller: TallerRow | null;
}

/** Favoritos de la planta, del más reciente al más antiguo. */
export async function fetchFavoritos(plantaId: string): Promise<FavoritoRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("proveedores_favoritos")
    .select("taller_id, creado_en, taller:talleres(*)")
    .eq("planta_id", plantaId)
    .order("creado_en", { ascending: false });
  if (error) throw new Error(`favoritos: ${error.message}`);
  return (data ?? []) as unknown as FavoritoRow[];
}

/**
 * Guarda o quita un proveedor favorito. Solo se puede guardar uno con el que ya hay un pedido
 * aceptado (función guardar_favorito).
 */
export async function marcarFavorito(
  plantaId: string,
  tallerId: string,
  guardar: boolean,
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.rpc("guardar_favorito", {
    p_planta_id: plantaId,
    p_taller_id: tallerId,
    p_guardar: guardar,
  });
  if (error) throw new Error(error.message);
}

/**
 * Mensajes del otro lado (no del propio rol) enviados después de `desde`.
 * Sirve para el contador de mensajes no leídos del chat.
 */
export async function contarMensajesNuevos(
  solicitudId: string,
  rol: "planta" | "vendedor",
  desde: string,
): Promise<number> {
  const sb = getSupabase();
  if (!sb) return 0;
  const otro = rol === "planta" ? "vendedor" : "planta";
  const { count, error } = await sb
    .from("mensajes_chat")
    .select("id", { count: "exact", head: true })
    .eq("solicitud_id", solicitudId)
    .eq("remitente_rol", otro)
    .gt("created_at", desde);
  if (error) throw new Error(`mensajes: ${error.message}`);
  return count ?? 0;
}

/** Unidades permitidas en el inventario; coinciden con la restricción de la base. */
export const UNIDADES_INVENTARIO = ["piezas", "metros", "pulgadas", "kilos"] as const;

/** Alta de producto en el inventario del taller. Un producto por nombre y taller. */
export async function crearProductoInventario(input: {
  tallerId: string;
  producto: string;
  categoria: string;
  descripcion: string;
  unidad: (typeof UNIDADES_INVENTARIO)[number];
  cantidad: number;
  precioUsd: number;
}): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("No hay conexión con la plataforma.");
  const { error } = await sb.from("inventario_talleres").insert({
    taller_id: input.tallerId,
    producto: input.producto.trim(),
    categoria: input.categoria.trim() || "General",
    descripcion: input.descripcion.trim(),
    unidad: input.unidad,
    cantidad: input.cantidad,
    precio_usd: input.precioUsd,
    disponible: input.cantidad > 0,
  });
  if (error) {
    if (error.code === "23505") throw new Error("Ya tienes un producto con ese nombre.");
    throw new Error(`No se pudo guardar el producto: ${error.message}`);
  }
}
