/**
 * Pantalla de acceso y registro (rutas /acceso y /registro).
 *
 * - Modo "login": correo y contraseña -> RPC iniciar_sesion. Al entrar guarda la sesión
 *   (lib/sesion.ts) y lleva al panel del tipo de cuenta (PANEL_ROL).
 * - Modo "register": pasos según el tipo de cuenta:
 *     planta (comprador): datos de empresa, ubicaciones con mapa.
 *     taller (vendedor): datos de empresa + procesos, materiales, tiempo y tarifa.
 *     transportista (conductor): identidad, vehículo (capacidad de carga), base en el mapa.
 *   Al final -> RPC registrar_perfil (la contraseña se cifra en la base) y entra al panel.
 * El tipo inicial se toma de la URL: /acceso?rol=comprador | vendedor | conductor.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Factory,
  LoaderCircle,
  MapPin,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  accountRoles,
  companySchema,
  driverSchema,
  type AccountRole,
  type Site,
} from "@/lib/registration";
import { LocationPicker } from "@/components/av/LocationPicker";
import { reverseGeocode } from "@/lib/routing";
import { CUENTAS_DEMO, type RolDemo } from "@/lib/demo-accounts";
import { cn } from "@/lib/utils";
import { iniciarSesionCuenta, registrarCuenta } from "@/lib/api";
import { guardarSesion, PANEL_ROL, type RolCuenta } from "@/lib/sesion";

const roleIcons = { comprador: Factory, vendedor: Building2, conductor: Truck };

type Details = {
  name: string;
  rif: string;
  email: string;
  contact: string;
  channel: string;
  password: string;
  cedula: string;
  license: string;
  licenseGrade: string;
  vehicle: string;
  plate: string;
  maxKg: string;
  cargo: string;
  dimensions: string;
  body: string;
  restrictions: string;
  zone: string;
  basePoint: { lat: number; lng: number } | null;
  procesos: string;
  materiales: string;
  tiempoHoras: string;
  tarifaEstimada: string;
};

const initialDetails: Details = {
  name: "",
  rif: "",
  email: "",
  contact: "",
  channel: "WhatsApp",
  password: "",
  cedula: "",
  license: "",
  licenseGrade: "Quinto grado",
  vehicle: "",
  plate: "",
  maxKg: "",
  cargo: "",
  dimensions: "",
  body: "Plataforma",
  restrictions: "",
  zone: "",
  basePoint: null,
  procesos: "",
  materiales: "",
  tiempoHoras: "",
  tarifaEstimada: "",
};

/**
 * Rol inicial según el enlace (?rol=comprador | vendedor | conductor). Las vistas protegidas
 * usan el nombre de la cuenta en la base ("transportista"), así que también se acepta.
 */
function rolDesdeEnlace(): AccountRole {
  if (typeof window === "undefined") return "comprador";
  const valor = new URLSearchParams(window.location.search).get("rol");
  const alias = valor === "transportista" ? "conductor" : valor;
  return accountRoles.some((item) => item.id === alias) ? (alias as AccountRole) : "comprador";
}

/** El tipo de cuenta de la base (comprador / vendedor / transportista) según el rol de la pantalla. */
function rolDeCuenta(role: AccountRole): RolCuenta {
  return role === "conductor" ? "transportista" : role;
}

export function Access({ mode }: { mode: "login" | "register" }) {
  // El tipo de la URL se lee al montar (no al crear el estado) para no desincronizar el render del servidor.
  const [role, setRole] = useState<AccountRole>("comprador");
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  // Al abrir /acceso?rol=... se elige ese tipo y se escribe su cuenta demo; solo falta pulsar "Entrar".
  useEffect(() => {
    const inicial = rolDesdeEnlace();
    setRole(inicial);
    setLoginEmail(CUENTAS_DEMO[inicial].correo);
    setLoginPassword(CUENTAS_DEMO[inicial].password);
  }, []);
  const [details, setDetails] = useState<Details>(initialDetails);
  const [sites, setSites] = useState<Site[]>([
    { id: 1, name: "", use: "Planta", address: "", point: null },
  ]);
  const [activeSite, setActiveSite] = useState(1);
  const navigate = useNavigate();
  const driver = role === "conductor";
  const current = sites.find((site) => site.id === activeSite);
  const selectedRole = accountRoles.find((item) => item.id === role);
  const steps = driver
    ? ["Identidad y acceso", "Vehículo y carga", "Base de operaciones", "Revisión"]
    : ["Datos de empresa", "Ubicaciones", "Revisión"];
  const lastStep = steps.length - 1;

  function setField<K extends keyof Details>(key: K, value: Details[K]) {
    setDetails((old) => ({ ...old, [key]: value }));
    setError("");
  }
  function patchSite(patch: Partial<Site>) {
    setSites((old) => old.map((site) => (site.id === activeSite ? { ...site, ...patch } : site)));
    setError("");
  }

  function entrar(rol: RolCuenta, perfilId: string, nombre: string, correo: string) {
    guardarSesion({ perfilId, rol, nombre, correo });
    void navigate({ to: PANEL_ROL[rol] });
  }

  async function submitLogin(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const cuenta = await iniciarSesionCuenta(loginEmail, loginPassword);
      entrar(cuenta.rol, cuenta.perfil_id, cuenta.nombre, cuenta.correo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }

  // Acceso rápido con una cuenta demo (ver lib/demo-accounts.ts).
  async function entrarComoDemo(rol: RolDemo) {
    const cuenta = CUENTAS_DEMO[rol];
    setLoginEmail(cuenta.correo);
    setLoginPassword(cuenta.password);
    setError("");
    setBusy(true);
    try {
      const entrada = await iniciarSesionCuenta(cuenta.correo, cuenta.password);
      entrar(entrada.rol, entrada.perfil_id, entrada.nombre, entrada.correo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }

  async function submitRegister(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (details.password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (step < lastStep) {
      setStep((old) => old + 1);
      return;
    }
    const result = driver
      ? driverSchema.safeParse({
          name: details.name,
          cedula: details.cedula,
          email: details.email,
          contact: details.contact,
          license: details.license,
          vehicle: details.vehicle,
          plate: details.plate,
          maxKg: details.maxKg,
          cargo: details.cargo,
          zone: details.zone,
          basePoint: details.basePoint,
        })
      : companySchema.safeParse({
          name: details.name,
          rif: details.rif,
          email: details.email,
          contact: details.contact,
          sites,
        });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Completa los datos de la cuenta.");
      return;
    }

    setBusy(true);
    try {
      const primera = driver ? null : sites[0];
      const punto = driver ? details.basePoint : (primera?.point ?? null);
      const cuenta = await registrarCuenta({
        rol: rolDeCuenta(role),
        nombre: details.name,
        correo: details.email,
        password: details.password,
        documento: driver ? details.cedula : details.rif,
        telefono: details.contact || null,
        datos: driver
          ? {
              licencia: details.license,
              grado_licencia: details.licenseGrade,
              vehiculo: details.vehicle,
              placa: details.plate,
              carroceria: details.body,
              carga_maxima_kg: Number(details.maxKg),
              dimensiones: details.dimensions,
              tipos_carga: details.cargo,
              restricciones: details.restrictions,
              zona: details.zone,
            }
          : {
              procesos: details.procesos,
              materiales: details.materiales,
              tiempo_fabricacion_hrs: details.tiempoHoras,
              tarifa_estimada_usd: details.tarifaEstimada,
              sitios: sites.map((site) => ({
                nombre: site.name,
                uso: site.use,
                direccion: site.address,
                latitud: site.point?.lat ?? null,
                longitud: site.point?.lng ?? null,
              })),
            },
        latitud: punto?.lat ?? null,
        longitud: punto?.lng ?? null,
        direccion: driver ? details.zone : (primera?.address ?? ""),
      });
      entrar(cuenta.rol, cuenta.perfil_id, cuenta.nombre, details.email);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear la cuenta.");
    } finally {
      setBusy(false);
    }
  }

  const roleSelector = (
    <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Tipo de cuenta">
      <p className="mb-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        Tipo de cuenta
      </p>
      <div className="space-y-3">
        {accountRoles.map((item) => {
          const Icon = roleIcons[item.id];
          return (
            <Button
              key={item.id}
              type="button"
              variant="outline"
              aria-pressed={role === item.id}
              className={cn(
                "h-auto w-full justify-start gap-3 rounded-2xl px-4 py-3 text-left",
                role === item.id && "border-primary bg-primary/10 text-primary",
              )}
              onClick={() => {
                setRole(item.id);
                setStep(0);
                setError("");
              }}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0">
                <span className="block font-semibold">{item.name}</span>
                <span className="block text-xs text-muted-foreground">{item.subtitle}</span>
              </span>
            </Button>
          );
        })}
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-6">
        <Link to="/" className="font-display text-2xl font-bold">
          activo<span className="text-primary">-ve</span>
        </Link>
        <Link to="/" className="text-sm text-muted-foreground">
          Volver al inicio
        </Link>
      </header>
      <main className="av-enter mx-auto max-w-5xl px-5 pb-12">
        <div className="border-b border-border pb-6 pt-5">
          <p className="mb-2 text-xs text-primary">CUENTA ACTIVO-VE</p>
          <h1 className="font-display text-3xl font-bold">
            {mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "login"
              ? `Entra como ${selectedRole?.name.toLowerCase()} con el correo y la contraseña de tu cuenta.`
              : "Completa los datos. Tu contraseña se guarda cifrada."}
          </p>
        </div>

        <div className="grid gap-8 py-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0">
            {mode === "login" ? (
              <form className="max-w-lg space-y-5" onSubmit={(event) => void submitLogin(event)}>
                <label className="block text-sm">
                  Correo
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nombre@empresa.com"
                    className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                <PasswordField
                  value={loginPassword}
                  onChange={setLoginPassword}
                  visible={visible}
                  onToggle={() => setVisible((old) => !old)}
                  autoComplete="current-password"
                />
                {error && (
                  <p role="alert" className="text-sm text-amber">
                    {error}
                  </p>
                )}
                <Button className="w-full" type="submit" disabled={busy}>
                  {busy && <LoaderCircle className="av-spin" />}
                  Entrar
                  <ArrowRight />
                </Button>
                <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
                  <p className="text-xs uppercase tracking-[0.15em] text-muted-foreground">
                    Acceso rápido de demostración
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(Object.keys(CUENTAS_DEMO) as RolDemo[]).map((rol) => (
                      <Button
                        key={rol}
                        type="button"
                        variant="outline"
                        className="rounded-full"
                        disabled={busy}
                        onClick={() => void entrarComoDemo(rol)}
                      >
                        {CUENTAS_DEMO[rol].etiqueta}
                      </Button>
                    ))}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">
                  ¿Aún no tienes cuenta?{" "}
                  <Link to="/registro" className="text-primary">
                    Crear cuenta
                  </Link>
                </p>
              </form>
            ) : (
              <form onSubmit={(event) => void submitRegister(event)}>
                <ol
                  className="mb-7 grid gap-3"
                  style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
                >
                  {steps.map((label, index) => (
                    <li
                      key={label}
                      className={cn(
                        "border-t-2 pt-3 text-xs sm:text-sm",
                        step >= index
                          ? "border-primary text-foreground"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      <span className="mb-1 flex items-center gap-2 text-primary">
                        {step > index ? <Check className="h-4 w-4" /> : `0${index + 1}`}
                      </span>
                      {label}
                    </li>
                  ))}
                </ol>

                <section key={`${role}-${step}`} className="av-enter space-y-5">
                  {step === 0 && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <TextField
                        label={driver ? "Nombre y apellido" : "Nombre de la empresa"}
                        value={details.name}
                        onChange={(v) => setField("name", v)}
                      />
                      {driver ? (
                        <DocumentoField
                          label="Cédula"
                          letras={["V", "E"]}
                          valor={details.cedula}
                          onChange={(v) => setField("cedula", v)}
                        />
                      ) : (
                        <DocumentoField
                          label="RIF"
                          letras={["J", "G"]}
                          rif
                          valor={details.rif}
                          onChange={(v) => setField("rif", v)}
                        />
                      )}
                      <TextField
                        label="Correo"
                        type="email"
                        value={details.email}
                        onChange={(v) => setField("email", v)}
                      />
                      <label className="block text-sm">
                        Medio de contacto
                        <select
                          value={details.channel}
                          onChange={(e) => {
                            setField("channel", e.target.value);
                            setField("contact", "");
                          }}
                          className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option>WhatsApp</option>
                          <option>Telegram</option>
                        </select>
                      </label>
                      {details.channel === "WhatsApp" ? (
                        <TelefonoField
                          label="Número de WhatsApp"
                          valor={details.contact}
                          onChange={(v) => setField("contact", v)}
                        />
                      ) : (
                        <TextField
                          label="Usuario de Telegram"
                          value={details.contact}
                          onChange={(v) => setField("contact", v)}
                          placeholder="@usuario"
                          maxLength={32}
                        />
                      )}
                      {driver && (
                        <>
                          <TextField
                            label="Número de licencia"
                            value={details.license}
                            onChange={(v) => setField("license", v.replace(/\D/g, "").slice(0, 10))}
                            inputMode="numeric"
                            placeholder="Solo números"
                          />
                          <label className="block text-sm">
                            Grado de licencia
                            <select
                              value={details.licenseGrade}
                              onChange={(e) => setField("licenseGrade", e.target.value)}
                              className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
                            >
                              <option>Tercer grado</option>
                              <option>Cuarto grado</option>
                              <option>Quinto grado</option>
                            </select>
                          </label>
                        </>
                      )}
                      <div className="sm:col-span-2">
                        <PasswordField
                          value={details.password}
                          onChange={(v) => setField("password", v)}
                          visible={visible}
                          onToggle={() => setVisible((old) => !old)}
                          autoComplete="new-password"
                          hint="Mínimo 8 caracteres. Se guarda cifrada."
                        />
                      </div>
                    </div>
                  )}

                  {step === 0 && role === "vendedor" && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <TextField
                        label="Procesos que realizas"
                        value={details.procesos}
                        onChange={(v) => setField("procesos", v)}
                        placeholder="torno, fresado, soldadura"
                      />
                      <TextField
                        label="Materiales que manejas"
                        value={details.materiales}
                        onChange={(v) => setField("materiales", v)}
                        placeholder="acero 4140, bronce"
                      />
                      <TextField
                        label="Tiempo típico de fabricación (horas)"
                        type="number"
                        value={details.tiempoHoras}
                        onChange={(v) => setField("tiempoHoras", v)}
                      />
                      <TextField
                        label="Tarifa estimada (USD)"
                        type="number"
                        value={details.tarifaEstimada}
                        onChange={(v) => setField("tarifaEstimada", v)}
                      />
                    </div>
                  )}

                  {step === 1 && driver && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <TextField
                        label="Marca, modelo y año"
                        value={details.vehicle}
                        onChange={(v) => setField("vehicle", v)}
                        placeholder="Ej. Chevrolet NPR 2020"
                      />
                      <TextField
                        label="Placa"
                        value={details.plate}
                        onChange={(v) => setField("plate", v)}
                      />
                      <label className="block text-sm">
                        Tipo de carrocería
                        <select
                          value={details.body}
                          onChange={(e) => setField("body", e.target.value)}
                          className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
                        >
                          {[
                            "Plataforma",
                            "Furgón",
                            "Estacas",
                            "Refrigerado",
                            "Camioneta",
                            "Otro",
                          ].map((item) => (
                            <option key={item}>{item}</option>
                          ))}
                        </select>
                      </label>
                      <TextField
                        label="Carga máxima (kg)"
                        type="number"
                        value={details.maxKg}
                        onChange={(v) => setField("maxKg", v)}
                      />
                      <TextField
                        label="Dimensiones útiles (m)"
                        value={details.dimensions}
                        onChange={(v) => setField("dimensions", v)}
                        placeholder="Ej. 4 × 2 × 2"
                      />
                      <TextField
                        label="Tipos de carga"
                        value={details.cargo}
                        onChange={(v) => setField("cargo", v)}
                        placeholder="Ej. acero, repuestos"
                      />
                      <label className="block text-sm sm:col-span-2">
                        Restricciones de carga
                        <textarea
                          value={details.restrictions}
                          onChange={(e) => setField("restrictions", e.target.value)}
                          placeholder="Ej. sin materiales peligrosos"
                          className="mt-2 min-h-24 w-full rounded-lg border border-input bg-card p-3 outline-none focus:ring-2 focus:ring-ring"
                        />
                      </label>
                    </div>
                  )}

                  {step === 2 && driver && (
                    <div className="space-y-4">
                      <TextField
                        label="Zona de operación"
                        value={details.zone}
                        onChange={(v) => setField("zone", v)}
                        placeholder="Ej. Valencia y alrededores"
                      />
                      <p className="text-sm text-muted-foreground">
                        Marca tu base de operaciones en el mapa.
                      </p>
                      <LocationPicker
                        point={details.basePoint}
                        onChange={(point) => setField("basePoint", point)}
                      />
                    </div>
                  )}

                  {step === 1 && !driver && (
                    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
                      <div className="space-y-3">
                        <h2 className="font-display text-lg font-bold">
                          {role === "comprador" ? "Plantas" : "Sedes y almacenes"}
                        </h2>
                        {sites.map((site, index) => (
                          <div
                            key={site.id}
                            className={cn(
                              "flex items-center rounded-lg border",
                              site.id === activeSite ? "border-primary" : "border-border",
                            )}
                          >
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => setActiveSite(site.id)}
                              className="h-auto min-h-12 min-w-0 flex-1 justify-start whitespace-normal text-left"
                            >
                              <MapPin />
                              {site.name || `Ubicación ${index + 1}`}
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Eliminar ubicación ${index + 1}`}
                              disabled={sites.length === 1}
                              onClick={() => {
                                const remaining = sites.filter((item) => item.id !== site.id);
                                setSites(remaining);
                                if (activeSite === site.id && remaining[0])
                                  setActiveSite(remaining[0].id);
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => {
                            const id = Math.max(...sites.map((site) => site.id)) + 1;
                            setSites((old) => [
                              ...old,
                              {
                                id,
                                name: "",
                                address: "",
                                use: role === "comprador" ? "Planta" : "Fabricación",
                                point: null,
                              },
                            ]);
                            setActiveSite(id);
                          }}
                        >
                          <Plus />
                          Agregar ubicación
                        </Button>
                      </div>
                      {current && (
                        <div className="min-w-0 space-y-4">
                          <div className="grid gap-4 sm:grid-cols-2">
                            <TextField
                              label="Nombre de la ubicación"
                              value={current.name}
                              onChange={(v) => patchSite({ name: v })}
                            />
                            {role === "vendedor" && (
                              <label className="block text-sm">
                                Uso de la ubicación
                                <select
                                  value={current.use}
                                  onChange={(e) => patchSite({ use: e.target.value })}
                                  className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
                                >
                                  {[
                                    "Fabricación",
                                    "Almacén de productos",
                                    "Fabricación y almacén",
                                    "Punto de despacho",
                                  ].map((item) => (
                                    <option key={item}>{item}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>
                          <LocationPicker
                            key={current.id}
                            point={current.point}
                            onChange={(point) => {
                              patchSite({ point });
                              // La dirección se llena sola con el punto del mapa (Nominatim).
                              const siteId = current.id;
                              reverseGeocode(point).then((text) => {
                                if (!text) return;
                                setSites((old) =>
                                  old.map((site) =>
                                    site.id === siteId ? { ...site, address: text } : site,
                                  ),
                                );
                              });
                            }}
                          />
                          <TextField
                            label="Dirección completa del punto"
                            value={current.address}
                            onChange={(v) => patchSite({ address: v })}
                            placeholder="Estado, ciudad, calle y referencia"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {step === lastStep && (
                    <div className="rounded-2xl bg-muted p-5 text-sm">
                      <p className="font-semibold">{details.name || "Tu cuenta"}</p>
                      <p className="mt-1 text-muted-foreground">
                        {selectedRole?.name} · {details.email}
                      </p>
                      <p className="mt-3 text-muted-foreground">
                        Al crear la cuenta entras directamente a tu panel.
                      </p>
                    </div>
                  )}
                </section>

                {error && (
                  <p role="alert" className="mt-4 text-sm text-amber">
                    {error}
                  </p>
                )}

                <div className="mt-7 flex items-center justify-between gap-3 border-t border-border pt-5">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={step === 0 || busy}
                    onClick={() => {
                      setStep((old) => old - 1);
                      setError("");
                    }}
                  >
                    <ArrowLeft /> Atrás
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy && <LoaderCircle className="av-spin" />}
                    {step === lastStep ? "Crear cuenta" : "Continuar"}
                    <ArrowRight />
                  </Button>
                </div>
                <p className="mt-5 text-sm text-muted-foreground">
                  ¿Ya tienes cuenta?{" "}
                  <Link to="/acceso" className="text-primary">
                    Iniciar sesión
                  </Link>
                </p>
              </form>
            )}
          </div>
          {roleSelector}
        </div>
      </main>
    </div>
  );
}

/**
 * Documento con letra fija (V/E para cédula, J/G para RIF) y dígitos limitados.
 * Guarda el valor completo ("V-12345678", "J-12345678-9"), que es lo que valida
 * registration.ts y recibe la base. El RIF agrega el guion antes del dígito verificador.
 */
function DocumentoField({
  label,
  letras,
  valor,
  onChange,
  rif = false,
}: {
  label: string;
  letras: string[];
  valor: string;
  onChange: (value: string) => void;
  rif?: boolean;
}) {
  const letra = letras.includes(valor.charAt(0)) ? valor.charAt(0) : (letras[0] ?? "");
  const digitos = valor
    .slice(1)
    .replace(/\D/g, "")
    .slice(0, rif ? 9 : 8);
  // El valor guardado siempre lleva el guion del RIF (J-12345678-9).
  const formato = (letraElegida: string, numeros: string) =>
    `${letraElegida}-${rif && numeros.length > 8 ? `${numeros.slice(0, 8)}-${numeros.slice(8)}` : numeros}`;
  const cuerpo = rif && digitos.length > 8 ? `${digitos.slice(0, 8)}-${digitos.slice(8)}` : digitos;
  return (
    <label className="block min-w-0 text-sm">
      {label}
      <div className="mt-2 flex gap-2">
        <select
          aria-label={`Letra del ${label.toLowerCase()}`}
          value={letra}
          onChange={(e) => onChange(formato(e.target.value, digitos))}
          className="w-20 rounded-lg border border-input bg-card px-2 py-3 outline-none focus:ring-2 focus:ring-ring"
        >
          {letras.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <input
          inputMode="numeric"
          value={cuerpo}
          placeholder={rif ? "12345678-9" : "12345678"}
          onChange={(e) =>
            onChange(formato(letra, e.target.value.replace(/\D/g, "").slice(0, rif ? 9 : 8)))
          }
          className="min-w-0 flex-1 rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
    </label>
  );
}

/** Teléfono de WhatsApp: prefijo +58 fijo y 10 dígitos. Guarda "+58" + dígitos. */
function TelefonoField({
  label,
  valor,
  onChange,
}: {
  label: string;
  valor: string;
  onChange: (value: string) => void;
}) {
  const base = valor.startsWith("+58") ? valor.slice(3) : valor;
  const digitos = base.replace(/\D/g, "").slice(0, 10);
  // Sin el 0 inicial de la operadora: 0412… se escribe como 412…
  const limpiar = (texto: string) => texto.replace(/\D/g, "").replace(/^0/, "").slice(0, 10);
  return (
    <label className="block min-w-0 text-sm">
      {label}
      <div className="mt-2 flex gap-2">
        <span className="flex items-center rounded-lg border border-input bg-muted px-3 py-3 text-muted-foreground">
          +58
        </span>
        <input
          inputMode="numeric"
          value={digitos}
          placeholder="4120000000"
          onChange={(e) => onChange(`+58${limpiar(e.target.value)}`)}
          className="min-w-0 flex-1 rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
    </label>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  maxLength,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: InputHTMLAttributes<HTMLInputElement>["type"];
  maxLength?: number;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <label className="block min-w-0 text-sm">
      {label}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring"
      />
    </label>
  );
}

function PasswordField({
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
  hint,
}: {
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm">
      Contraseña
      <div className="relative mt-2">
        <input
          required
          minLength={8}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-input bg-card px-3 py-3 pr-12 outline-none focus:ring-2 focus:ring-ring"
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="absolute right-1 top-1"
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          onClick={onToggle}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
