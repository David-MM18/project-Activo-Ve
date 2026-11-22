/**
 * Panel del taller (/vendedor). Solo para cuentas de tipo taller (RequiereSesion).
 * El taller se identifica por talleres.perfil_id = UUID de la sesión.
 *
 * Pestañas: Solicitudes (chat y ofertas con precio, plazo y neto después de comisión),
 * Inventario (productos del taller) y Envíos. Las solicitudes llegan en vivo por Realtime.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Bell, LoaderCircle, RefreshCw, Send } from "lucide-react";
import { Card, PageTitle, Pills, Shell } from "@/components/av/ui";
import { ChatModal } from "@/components/av/ChatModal";
import { Tracking } from "@/components/av/Tracking";
import { Button } from "@/components/ui/button";
import {
  crearProductoInventario,
  fetchInventarioTaller,
  UNIDADES_INVENTARIO,
  fetchSolicitudesCotizacion,
  fetchCobros,
  fetchConfiguracionCobros,
  type CobroRow,
  fetchTallerDeSesion,
  isSupabaseConfigured,
  responderPresupuesto,
  type InventarioTallerRow,
  type SolicitudCotizacion,
  type TallerRow,
} from "@/lib/api";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { getSupabase } from "@/lib/supabase";
import { RequiereSesion } from "@/components/av/Sesion";
import { PerfilCuenta } from "@/components/av/PerfilCuenta";
import { useSesion } from "@/lib/sesion";

export const Route = createFileRoute("/vendedor")({
  head: () => ({
    meta: [
      { title: "Vendedor · activo-ve" },
      {
        name: "description",
        content: "Solicitudes de chat y presupuesto, inventario y envíos del taller.",
      },
      { property: "og:title", content: "Vendedor · activo-ve" },
      { property: "og:description", content: "Responde a las solicitudes de las plantas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Vendedor,
});

/** Vista del taller: solo para cuentas de tipo taller (vendedor). */
function Vendedor() {
  return (
    <RequiereSesion rol="vendedor" titulo="Panel del taller">
      <PanelVendedor />
    </RequiereSesion>
  );
}

const tabs = ["Solicitudes", "Inventario", "Envíos", "Mi perfil"] as const;

function PanelVendedor() {
  const { sesion } = useSesion();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Solicitudes");
  const [talleres, setTalleres] = useState<TallerRow[]>([]);
  const [tallerId, setTallerId] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!isSupabaseConfigured) {
      setError("No hay conexión con la plataforma para cargar solicitudes e inventario.");
      return;
    }
    if (!sesion) return;
    fetchTallerDeSesion(sesion.perfilId)
      .then((row) => {
        if (cancelled) return;
        setTalleres(row ? [row] : []);
        setTallerId(row?.id ?? "");
        if (!row) setError("Tu cuenta no tiene una ficha de taller asociada.");
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudieron cargar los talleres.");
      });
    return () => {
      cancelled = true;
    };
  }, [sesion?.perfilId]);

  const selected = talleres.find((item) => item.id === tallerId);

  return (
    <Shell>
      <PageTitle
        kicker={selected?.zona_industrial ?? "Proveedor del corredor"}
        title="Panel del vendedor"
      />

      <Pills options={tabs} value={tab} onChange={setTab} />
      {error && (
        <Card className="mb-4 border-amber/30">
          <p role="alert" className="text-sm text-amber">
            {error}
          </p>
        </Card>
      )}
      {tab === "Solicitudes" && tallerId && (
        <SolicitudesInbox
          key={`${tallerId}-${refresh}`}
          tallerId={tallerId}
          seller={selected?.nombre ?? "Taller"}
          onRefresh={() => setRefresh((value) => value + 1)}
        />
      )}
      {tab === "Inventario" && tallerId && (
        <InventoryPanel key={`inventory-${tallerId}`} tallerId={tallerId} />
      )}
      {tab === "Envíos" && <Tracking role="vendedor" />}
      {tab === "Mi perfil" && <PerfilCuenta />}
    </Shell>
  );
}

function SolicitudesInbox({
  tallerId,
  seller,
  onRefresh,
}: {
  tallerId: string;
  seller: string;
  onRefresh: () => void;
}) {
  const [requests, setRequests] = useState<SolicitudCotizacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [comision, setComision] = useState<number | null>(null);
  const [ivaPct, setIvaPct] = useState<number | null>(null);
  const [recargoPct, setRecargoPct] = useState<number | null>(null);
  const [cobros, setCobros] = useState<CobroRow[]>([]);
  useEffect(() => {
    fetchConfiguracionCobros()
      .then((config) => {
        setComision(config["comision_proveedor_pct"] ?? null);
        setIvaPct(config["iva_pct"] ?? null);
        setRecargoPct(config["recargo_instalacion_pct"] ?? null);
      })
      .catch(() => setComision(null));
  }, []);
  const [hours, setHours] = useState("");
  const [conInstalacion, setConInstalacion] = useState(false);
  const [contratista, setContratista] = useState("");
  const [especialidad, setEspecialidad] = useState("");
  const [precioInstalacion, setPrecioInstalacion] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [rows, cobroRows] = await Promise.all([
        fetchSolicitudesCotizacion({ tallerId }),
        fetchCobros(),
      ]);
      setRequests(rows);
      setCobros(cobroRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudieron cargar las solicitudes.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    const supabase = getSupabase();
    const channel = supabase
      ?.channel(`solicitudes-vendedor-${tallerId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "solicitudes_cotizacion",
          filter: `taller_id=eq.${tallerId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [tallerId]);

  async function sendQuote(request: SolicitudCotizacion) {
    if (Number(price) <= 0 || Number(hours) <= 0) {
      setError("Indica un precio y un plazo mayores que cero.");
      return;
    }
    if (conInstalacion && (!contratista.trim() || Number(precioInstalacion) <= 0)) {
      setError("Indica el contratista y el precio de la instalación.");
      return;
    }
    setBusyId(request.id);
    setError("");
    try {
      await responderPresupuesto(
        request.id,
        Number(price),
        Number(hours),
        seller,
        conInstalacion
          ? {
              contratistaNombre: contratista.trim(),
              contratistaEspecialidad: especialidad.trim(),
              precioUsd: Number(precioInstalacion),
            }
          : null,
      );
      setPrice("");
      setHours("");
      setConInstalacion(false);
      setContratista("");
      setEspecialidad("");
      setPrecioInstalacion("");
      await load();
      onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar el presupuesto.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading)
    return (
      <Card className="flex items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircle className="av-spin" />
        Cargando solicitudes guardadas…
      </Card>
    );
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Solicitudes de plantas</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chat y presupuesto vinculados a cada orden.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw />
          Actualizar
        </Button>
      </div>
      {error && (
        <Card className="border-amber/30">
          <p role="alert" className="text-sm text-amber">
            {error}
          </p>
        </Card>
      )}
      {requests.length === 0 ? (
        <Card className="py-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">No hay solicitudes nuevas</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cuando una planta solicite un chat y presupuesto, aparecerá aquí.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {requests.map((request) => (
            <Card key={request.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {request.orden?.codigo_orden} · {request.orden?.planta_nombre}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold">
                    {request.producto_solicitado}
                  </h3>
                </div>
                <Status status={request.estado} />
              </div>
              <p className="text-sm text-muted-foreground">{request.mensaje_inicial}</p>
              {request.aviso_estado === "pendiente_configuracion" && (
                <p className="rounded-lg bg-amber/10 p-3 text-xs text-amber">
                  Nueva solicitud visible en esta bandeja. El correo/Telegram externo requiere un
                  canal verificado.
                </p>
              )}
              <ChatModal
                requestId={request.id}
                seller={request.orden?.planta_nombre ?? "Planta"}
                title={`Chat · ${request.orden?.codigo_orden ?? "Solicitud"}`}
                role="vendedor"
                senderName={seller}
              />
              {request.estado === "solicitada" && (
                <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block text-sm">
                    Presupuesto (USD)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      placeholder="Ej. 420"
                      className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                    />
                  </label>
                  <label className="block text-sm">
                    Plazo (horas)
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={hours}
                      onChange={(event) => setHours(event.target.value)}
                      placeholder="Ej. 18"
                      className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                    />
                  </label>
                  <div className="space-y-3 sm:col-span-3">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={conInstalacion}
                        onChange={(event) => setConInstalacion(event.target.checked)}
                      />
                      Ofrecer instalación con un contratista
                    </label>
                    {conInstalacion && (
                      <div className="grid gap-3 rounded-xl bg-muted p-4 sm:grid-cols-3">
                        <label className="block text-sm">
                          Contratista
                          <input
                            value={contratista}
                            onChange={(e) => setContratista(e.target.value)}
                            placeholder="Nombre de la empresa o técnico"
                            className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                          />
                        </label>
                        <label className="block text-sm">
                          Especialidad
                          <input
                            value={especialidad}
                            onChange={(e) => setEspecialidad(e.target.value)}
                            placeholder="Ej. montaje de reductores"
                            className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                          />
                        </label>
                        <label className="block text-sm">
                          Precio de instalación (USD)
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={precioInstalacion}
                            onChange={(e) => setPrecioInstalacion(e.target.value)}
                            className="mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5"
                          />
                        </label>
                        <p className="text-xs text-muted-foreground sm:col-span-3">
                          La planta decide si la incluye. Si la incluye, la plataforma suma un
                          recargo del 15 % sobre el precio del producto, que paga la planta.
                        </p>
                      </div>
                    )}
                  </div>
                  <Button disabled={busyId === request.id} onClick={() => void sendQuote(request)}>
                    {busyId === request.id ? <LoaderCircle className="av-spin" /> : <Send />}
                    Enviar oferta
                  </Button>
                </div>
              )}
              {(request.estado === "presupuesto_enviado" || request.estado === "aceptada") &&
                request.precio_ofertado_usd != null && (
                  <DesgloseCostos
                    request={request}
                    cobro={cobros.find((item) => item.solicitud_id === request.id) ?? null}
                    ivaPct={ivaPct}
                    recargoPct={recargoPct}
                  />
                )}
              {request.estado === "presupuesto_enviado" && request.precio_ofertado_usd != null && (
                <p className="rounded-xl bg-muted p-3 text-sm">
                  Oferta enviada: <strong>{formatMoney(request.precio_ofertado_usd, "USD")}</strong>{" "}
                  · {request.plazo_ofertado_hrs} horas.
                  {request.instalacion_ofrecida && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Instalación ofrecida con {request.contratista_nombre} (
                      {request.contratista_especialidad || "sin especialidad indicada"}) por{" "}
                      {formatMoney(request.precio_instalacion_usd ?? 0, "USD")}.
                      {request.instalacion_solicitada
                        ? " La planta la incluyó."
                        : " Aún no la incluye la planta."}
                    </span>
                  )}
                  {comision != null && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Recibes{" "}
                      {formatMoney(request.precio_ofertado_usd * (1 - comision / 100), "USD")}{" "}
                      después de la comisión de la plataforma ({comision} %). La planta paga además
                      el IVA.
                    </span>
                  )}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Inventario del taller: lista los productos y permite agregar nuevos
 * (nombre, categoría, unidad de medida, cantidad y precio). Escribe en inventario_talleres.
 */
function InventoryPanel({ tallerId }: { tallerId: string }) {
  const [items, setItems] = useState<InventarioTallerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    producto: "",
    categoria: "",
    descripcion: "",
    unidad: "piezas" as (typeof UNIDADES_INVENTARIO)[number],
    cantidad: "",
    precio: "",
  });

  async function load() {
    setLoading(true);
    try {
      setItems(await fetchInventarioTaller(tallerId));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [tallerId]);

  async function add(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved("");
    const cantidad = Number(form.cantidad);
    const precio = Number(form.precio);
    if (!form.producto.trim()) return setError("Indica el nombre del producto.");
    if (!Number.isFinite(cantidad) || cantidad < 0)
      return setError("La cantidad debe ser cero o mayor.");
    if (!Number.isFinite(precio) || precio < 0) return setError("El precio debe ser cero o mayor.");
    setSaving(true);
    try {
      await crearProductoInventario({
        tallerId,
        producto: form.producto,
        categoria: form.categoria,
        descripcion: form.descripcion,
        unidad: form.unidad,
        cantidad,
        precioUsd: precio,
      });
      setSaved(`"${form.producto.trim()}" se agregó al inventario.`);
      setForm({
        producto: "",
        categoria: "",
        descripcion: "",
        unidad: form.unidad,
        cantidad: "",
        precio: "",
      });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el producto.");
    } finally {
      setSaving(false);
    }
  }

  const field = "mt-2 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <Card>
        <h2 className="font-display text-lg font-bold">Agregar producto</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Las plantas encuentran tus productos por nombre, categoría y descripción.
        </p>
        <form className="mt-4 space-y-4" onSubmit={(event) => void add(event)}>
          <label className="block text-sm font-medium">
            Nombre del producto
            <input
              required
              value={form.producto}
              onChange={(e) => setForm({ ...form, producto: e.target.value })}
              placeholder="Ej. Eje sinfín para reductor"
              className={field}
            />
          </label>
          <label className="block text-sm font-medium">
            Categoría
            <input
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
              placeholder="Ej. Transmisión, rodamientos, aceros"
              className={field}
            />
          </label>
          <label className="block text-sm font-medium">
            Descripción
            <textarea
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              rows={3}
              placeholder="Material, medidas, estado"
              className={field}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">
              Unidad
              <select
                value={form.unidad}
                onChange={(e) =>
                  setForm({
                    ...form,
                    unidad: e.target.value as (typeof UNIDADES_INVENTARIO)[number],
                  })
                }
                className={field}
              >
                {UNIDADES_INVENTARIO.map((unidad) => (
                  <option key={unidad} value={unidad}>
                    {unidad}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Cantidad
              <input
                type="number"
                min="0"
                step="1"
                required
                value={form.cantidad}
                onChange={(e) => setForm({ ...form, cantidad: e.target.value })}
                className={field}
              />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Precio por unidad (USD)
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={form.precio}
              onChange={(e) => setForm({ ...form, precio: e.target.value })}
              className={field}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-amber">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-sm text-mint">
              {saved}
            </p>
          )}
          <Button type="submit" className="w-full rounded-full" disabled={saving}>
            {saving && <LoaderCircle className="av-spin" />}
            Guardar producto
          </Button>
        </form>
      </Card>

      <section className="min-w-0 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Inventario ({items.length})</h2>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw />
            Actualizar
          </Button>
        </div>
        {loading ? (
          <Card className="text-sm text-muted-foreground">Cargando inventario…</Card>
        ) : items.length === 0 ? (
          <Card className="text-sm text-muted-foreground">
            Aún no tienes productos. Agrega el primero con el formulario.
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <Card key={item.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{item.categoria}</p>
                    <h3 className="font-semibold">{item.producto}</h3>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold",
                      item.disponible && item.cantidad > 0
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {item.cantidad > 0 ? "Disponible" : "Agotado"}
                  </span>
                </div>
                {item.descripcion && (
                  <p className="mt-2 text-sm text-muted-foreground">{item.descripcion}</p>
                )}
                <div className="mt-4 flex justify-between border-t border-border pt-3 text-sm">
                  <span>
                    {item.cantidad} {item.unidad}
                  </span>
                  <strong>
                    {formatMoney(item.precio_usd, "USD")} / {item.unidad.replace(/s$/, "")}
                  </strong>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Status({ status }: { status: string }) {
  const label =
    status === "solicitada"
      ? "Nueva solicitud"
      : status === "presupuesto_enviado"
        ? "Presupuesto enviado"
        : status === "aceptada"
          ? "Aceptada"
          : status;
  const color =
    status === "aceptada"
      ? "bg-primary/15 text-primary"
      : status === "presupuesto_enviado"
        ? "bg-mint/15 text-mint"
        : "bg-amber/15 text-amber";
  return <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", color)}>{label}</span>;
}

/**
 * Lo que paga la planta, línea por línea: producto, instalación con contratista, recargo de la
 * plataforma (solo sobre el producto), costo de envío, subtotal, IVA y total. Antes de pagar el
 * envío aún no existe, porque el transporte se elige al pagar.
 */
function DesgloseCostos({
  request,
  cobro,
  ivaPct,
  recargoPct,
}: {
  request: SolicitudCotizacion;
  cobro: CobroRow | null;
  ivaPct: number | null;
  recargoPct: number | null;
}) {
  const producto = request.precio_ofertado_usd ?? 0;
  const instalacion = request.instalacion_solicitada ? (request.precio_instalacion_usd ?? 0) : 0;
  const recargo = cobro
    ? cobro.recargo_instalacion_usd
    : request.instalacion_solicitada
      ? producto * ((recargoPct ?? 0) / 100)
      : 0;
  const envio = cobro ? cobro.costo_envio_usd : 0;
  const subtotal = producto + instalacion + recargo + envio;
  const iva = cobro ? cobro.iva_usd : subtotal * ((ivaPct ?? 0) / 100);
  const total = cobro ? cobro.total_pagar_usd : subtotal + iva;

  const filas: [string, string][] = [["Producto", formatMoney(producto, "USD")]];
  if (instalacion > 0) filas.push(["Instalación con contratista", formatMoney(instalacion, "USD")]);
  if (recargo > 0)
    filas.push([
      `Recargo de la plataforma (${recargoPct ?? 0} % del producto)`,
      formatMoney(recargo, "USD"),
    ]);
  filas.push([
    "Costo de envío",
    cobro ? formatMoney(envio, "USD") : "Se calcula cuando la planta paga",
  ]);
  filas.push(["Subtotal", formatMoney(subtotal, "USD")]);
  filas.push([`IVA ${cobro?.iva_pct ?? ivaPct ?? 0} %`, formatMoney(iva, "USD")]);

  return (
    <div className="space-y-2 rounded-xl border border-border p-4 text-sm">
      <p className="font-semibold">Desglose de la planta</p>
      <dl className="space-y-1.5">
        {filas.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{etiqueta}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
          <dt>Total que paga la planta</dt>
          <dd>{formatMoney(total, "USD")}</dd>
        </div>
      </dl>
      {cobro && (
        <p className="text-xs text-muted-foreground">
          Comisión de la plataforma: {formatMoney(cobro.comision_proveedor_usd, "USD")}. Recibes{" "}
          {formatMoney(cobro.neto_proveedor_usd, "USD")}.
        </p>
      )}
    </div>
  );
}
