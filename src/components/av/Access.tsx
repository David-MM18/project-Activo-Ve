import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type InputHTMLAttributes } from "react";
import { ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, Eye, EyeOff, Factory, MapPin, Plus, Trash2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountRoles, companySchema, driverSchema, type AccountRole, type Site } from "@/lib/registration";
import { LocationPicker } from "@/components/av/LocationPicker";
import { cn } from "@/lib/utils";

const roleIcons = { comprador: Factory, vendedor: Building2, conductor: Truck };
export function Access({ mode }: { mode: "login" | "register" }) {
  const [role, setRole] = useState<AccountRole>("comprador");
  const [step, setStep] = useState(0);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [details, setDetails] = useState({ name: "", rif: "", email: "", contact: "", channel: "WhatsApp", cedula: "", license: "", licenseGrade: "Quinto grado", vehicle: "", plate: "", maxKg: "", cargo: "", dimensions: "", body: "Plataforma", restrictions: "", zone: "", basePoint: null as { lat: number; lng: number } | null });
  const [sites, setSites] = useState<Site[]>([{ id: 1, name: "", use: "Planta", address: "", point: null }]);
  const [activeSite, setActiveSite] = useState(1);
  const navigate = useNavigate();
  const driver = role === "conductor";
  const current = sites.find((site) => site.id === activeSite);
  const selectedRole = accountRoles.find((item) => item.id === role);
  const steps = driver ? ["Identidad y contacto", "Vehículo y carga", "Base de operaciones", "Revisión"] : ["Datos de empresa", "Ubicaciones", "Revisión"];
  const lastStep = steps.length - 1;
  function setField(key: keyof typeof details, value: string) { setDetails((old) => ({ ...old, [key]: value })); setError(""); }
  function patchSite(patch: Partial<Site>) { setSites((old) => old.map((site) => site.id === activeSite ? { ...site, ...patch } : site)); setError(""); }
  function enterPanel() { if (selectedRole) void navigate({ to: selectedRole.panel }); }
  type StringKeys = { [K in keyof typeof details]: (typeof details)[K] extends string ? K : never }[keyof typeof details];
  const input = (key: StringKeys, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => <Field label={label} value={details[key]} onChange={(event) => setField(key, event.target.value)} {...props} />;

  const roleSelector = (
    <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Tipo de cuenta">
      <p className="mb-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">Tipo de cuenta</p>
      <div className="space-y-3">
        {accountRoles.map((item) => { const Icon = roleIcons[item.id]; return (
          <Button key={item.id} type="button" variant="outline" aria-pressed={role === item.id} className={cn("h-auto w-full justify-start gap-3 rounded-2xl px-4 py-3 text-left", role === item.id && "border-primary bg-primary/10 text-primary")} onClick={() => { setRole(item.id); setStep(0); setComplete(false); setError(""); setSites((old) => old.map((site) => ({ ...site, use: item.id === "comprador" ? "Planta" : site.use === "Planta" ? "Fabricación" : site.use }))); }}>
            <Icon className="h-5 w-5 shrink-0" />
            <span className="min-w-0">
              <span className="block font-semibold">{item.name}</span>
              <span className="block text-xs text-muted-foreground">{item.subtitle}</span>
            </span>
          </Button>
        ); })}
      </div>
    </aside>
  );

  return <div className="min-h-screen bg-background text-foreground">
    <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-6">
      <Link to="/" className="font-display text-2xl font-bold">activo<span className="text-primary">-ve</span></Link>
      <Link to="/" className="text-sm text-muted-foreground">Volver a la beta</Link>
    </header>
    <main className="av-enter mx-auto max-w-5xl px-5 pb-12">
      <div className="border-b border-border pb-6 pt-5">
        <p className="mb-2 text-xs text-primary">CUENTA ACTIVO-VE</p>
        <h1 className="font-display text-3xl font-bold">{mode === "login" ? "Acceder al sistema" : "Crear cuenta"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Beta visual · No crea cuentas reales ni guarda datos al recargar.</p>
      </div>
      {complete ? <section className="av-enter space-y-5 border-t border-border py-8">
        <CheckCircle2 className="h-10 w-10 text-mint" />
        <h2 className="font-display text-2xl font-bold">Registro de ejemplo completado</h2>
        <p className="text-sm text-muted-foreground">{details.name} · {selectedRole?.name} · {details.email}</p>
        <Summary details={details} driver={driver} sites={sites} />
        <Button onClick={enterPanel}>Abrir panel de ejemplo <ArrowRight /></Button>
      </section> : (
        <div className="grid gap-8 py-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0">
            {mode === "login" ? <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); enterPanel(); }}>
              {input("email", "Correo", { type: "email", autoComplete: "email", placeholder: "nombre@empresa.com" })}
              <label className="block text-sm">Contraseña de ejemplo<div className="relative mt-2"><input required minLength={6} type={visible ? "text" : "password"} autoComplete="off" placeholder="Solo para esta demostración" className="w-full rounded-lg border border-input bg-card px-3 py-3 pr-12 outline-none focus:ring-2 focus:ring-ring" /><Button type="button" size="icon" variant="ghost" className="absolute right-1 top-1" aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setVisible((old) => !old)}>{visible ? <EyeOff /> : <Eye />}</Button></div></label>
              <Button className="w-full" type="submit">Acceder a la demo como {selectedRole?.name.toLowerCase()} <ArrowRight /></Button>
              <p className="text-sm text-muted-foreground">¿Primera vez? <Link to="/registro" className="text-primary">Crear cuenta</Link></p>
            </form> : <form onSubmit={(event) => {
              event.preventDefault(); setError("");
              if (step >= 1) {
                const result = driver ? driverSchema.safeParse(details) : companySchema.safeParse({ ...details, sites });
                if (!result.success) { setError(result.error.issues[0]?.message ?? "Completa los datos y selecciona un punto en cada mapa."); return; }
              }
              if (step === lastStep) setComplete(true); else setStep((old) => old + 1);
            }}>
              <ol className="mb-7 grid grid-cols-3 gap-3">{steps.map((label, index) => <li key={label} className={cn("border-t-2 pt-3 text-xs sm:text-sm", step >= index ? "border-primary text-foreground" : "border-border text-muted-foreground")}><span className="mb-1 flex items-center gap-2 text-primary">{step > index ? <Check className="h-4 w-4" /> : `0${index + 1}`}</span>{label}</li>)}</ol>
              <section key={`${role}-${step}`} className="av-enter">
                {step === 0 && <div className="grid gap-5 sm:grid-cols-2">
                  {input("name", driver ? "Nombre y apellido" : "Nombre de la empresa", { autoComplete: "organization" })}
                  {driver ? input("cedula", "Cédula", { placeholder: "V-12345678" }) : input("rif", "RIF", { placeholder: "J-12345678-9" })}
                  {input("email", "Correo", { type: "email", autoComplete: "email" })}
                  <Select label="Medio de contacto" value={details.channel} options={["WhatsApp", "Telegram"]} onChange={(value) => setField("channel", value)} />
                  {input("contact", details.channel === "WhatsApp" ? "Número de WhatsApp" : "Usuario o teléfono de Telegram", { placeholder: details.channel === "WhatsApp" ? "+58 412 000 0000" : "@usuario" })}
                  {driver && <>{input("license", "Número de licencia")}
                    <Select label="Grado de licencia" value={details.licenseGrade} options={["Tercer grado", "Cuarto grado", "Quinto grado"]} onChange={(value) => setField("licenseGrade", value)} /></>}
                </div>}
                {step === 1 && driver && <div className="grid gap-5 sm:grid-cols-2">
                  {input("vehicle", "Marca, modelo y año", { placeholder: "Ej. Chevrolet NPR 2020" })}
                  {input("plate", "Placa")}
                  <Select label="Tipo de carrocería" value={details.body} options={["Plataforma", "Furgón", "Estacas", "Refrigerado", "Camioneta", "Otro"]} onChange={(value) => setField("body", value)} />
                  {input("maxKg", "Carga máxima (kg)", { type: "number", min: 1, step: 1 })}
                  {input("dimensions", "Dimensiones útiles: largo × ancho × alto (m)", { required: false, placeholder: "Ej. 4 × 2 × 2" })}
                  {input("cargo", "Tipos de carga que puedes transportar", { placeholder: "Ej. acero, repuestos, maquinaria" })}
                  <label className="block text-sm sm:col-span-2">Restricciones de carga<textarea value={details.restrictions} onChange={(e) => setField("restrictions", e.target.value)} placeholder="Ej. sin materiales peligrosos; requiere montacargas" className="mt-2 min-h-24 w-full rounded-lg border border-input bg-card p-3 outline-none focus:ring-2 focus:ring-ring" /></label>
                </div>}
                {step === 1 && !driver && <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
                  <div className="space-y-3"><h2 className="font-display text-lg font-bold">{role === "comprador" ? "Plantas" : "Sedes y almacenes"}</h2>
                    {sites.map((site, index) => <div key={site.id} className={cn("flex items-center rounded-lg border", site.id === activeSite ? "border-primary" : "border-border")}><Button type="button" variant="ghost" onClick={() => setActiveSite(site.id)} className="h-auto min-h-12 min-w-0 flex-1 justify-start whitespace-normal text-left"><MapPin />{site.name || `Ubicación ${index + 1}`}</Button><Button type="button" size="icon" variant="ghost" aria-label={`Eliminar ubicación ${index + 1}`} disabled={sites.length === 1} onClick={() => { const remaining = sites.filter((item) => item.id !== site.id); setSites(remaining); if (activeSite === site.id && remaining[0]) setActiveSite(remaining[0].id); }}><Trash2 /></Button></div>)}
                    <Button type="button" variant="outline" className="w-full" onClick={() => { const id = Math.max(...sites.map((site) => site.id)) + 1; setSites((old) => [...old, { id, name: "", address: "", use: role === "comprador" ? "Planta" : "Fabricación", point: null }]); setActiveSite(id); }}><Plus />Agregar ubicación</Button>
                  </div>
                  {current && <div className="min-w-0 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2"><Field label="Nombre de la ubicación" value={current.name} onChange={(e) => patchSite({ name: e.target.value })} />
                      {role === "vendedor" && <Select label="Uso de la ubicación" value={current.use === "Planta" ? "Fabricación" : current.use} options={["Fabricación", "Almacén de productos", "Fabricación y almacén", "Punto de despacho"]} onChange={(value) => patchSite({ use: value })} />}
                    </div>
                    <LocationPicker key={current.id} point={current.point} onChange={(point) => patchSite({ point })} />
                    <Field label="Dirección completa del punto" placeholder="Estado, ciudad, calle, edificio y referencia" value={current.address} onChange={(e) => patchSite({ address: e.target.value })} />
                  </div>}
                </div>}
                {step === 2 && driver && <div className="space-y-4">
                  {input("zone", "Zona de operación", { placeholder: "Ej. Valencia y alrededores" })}
                  <LocationPicker point={details.basePoint} onChange={(point) => setDetails((old) => ({ ...old, basePoint: point }))} />
                </div>}
                {step === lastStep && <Summary details={details} driver={driver} sites={sites} />}
              </section>
              {error && <p role="alert" className="mt-4 text-sm text-amber">{error === "Required" || error.includes("Expected object") ? "Selecciona un punto en el mapa para cada ubicación." : error}</p>}
              <div className="mt-7 flex items-center justify-between gap-3 border-t border-border pt-5">
                <Button type="button" variant="ghost" disabled={step === 0} onClick={() => { setStep((old) => old - 1); setError(""); }}><ArrowLeft /> Atrás</Button>
                <Button type="submit">{step === lastStep ? "Completar registro de ejemplo" : "Continuar"}<ArrowRight /></Button>
              </div>
              <p className="mt-5 text-sm text-muted-foreground">¿Ya tienes cuenta? <Link to="/acceso" className="text-primary">Acceder</Link></p>
            </form>}
          </div>
          {roleSelector}
        </div>
      )}
    </main>
  </div>;
}

function Field({ label, required = true, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block min-w-0 text-sm">{label}<input required={required} {...props} className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring" /></label>;
}
function Select({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label className="block text-sm">{label}<select value={value} onChange={(e) => onChange(e.target.value)} className="mt-2 w-full rounded-lg border border-input bg-card px-3 py-3 outline-none focus:ring-2 focus:ring-ring">{options.map((option) => <option key={option}>{option}</option>)}</select></label>;
}
function Summary({ details, driver, sites }: { details: { name: string; rif: string; email: string; channel: string; contact: string; cedula: string; license: string; licenseGrade: string; vehicle: string; plate: string; maxKg: string; cargo: string; body: string; dimensions: string; restrictions: string; zone: string; basePoint: { lat: number; lng: number } | null }; driver: boolean; sites: Site[] }) {
  const rows = [[driver ? "Nombre" : "Empresa", details.name], [driver ? "Cédula" : "RIF", driver ? details.cedula : details.rif], ["Correo", details.email], [details.channel, details.contact], ...(driver ? [["Licencia", `${details.license} · ${details.licenseGrade}`], ["Vehículo", `${details.vehicle} · ${details.plate}`], ["Carrocería", details.body], ["Carga máxima", `${details.maxKg} kg`], ["Tipos de carga", details.cargo], ["Dimensiones", details.dimensions || "No indicadas"], ["Restricciones", details.restrictions || "No indicadas"], ["Zona de operación", details.zone], ["Base", details.basePoint ? `${details.basePoint.lat.toFixed(6)}, ${details.basePoint.lng.toFixed(6)}` : "No seleccionada"]] : [])];
  return <div className="space-y-6"><dl className="grid gap-4 sm:grid-cols-2">{rows.map(([label, value]) => <div key={label} className="min-w-0 border-b border-border pb-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value}</dd></div>)}</dl>
    {!driver && <div className="space-y-3">{sites.map((site) => <div key={site.id} className="rounded-lg border border-border p-4"><p className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-primary" />{site.name}</p><p className="mt-2 text-sm text-muted-foreground">{site.use} · {site.address}</p><p className="mt-2 text-xs text-mint">{site.point?.lat.toFixed(6)}, {site.point?.lng.toFixed(6)}</p></div>)}</div>}
  </div>;
}
