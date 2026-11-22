/**
 * Perfil de la cuenta activa (pestaña "Mi perfil" de cada panel).
 *
 * Lee la cuenta con la RPC obtener_perfil (sin contraseña) y guarda cambios con
 * actualizar_perfil. Cada tipo de cuenta edita solo sus datos:
 *  - planta: teléfono (la ubicación se cambia desde la solicitud).
 *  - taller: teléfono, procesos, materiales, tiempo y tarifa de fabricación.
 *  - transportista: teléfono, vehículo, carga máxima y tipos de carga.
 * El documento y el correo no se cambian aquí (identifican la cuenta).
 */
import { useEffect, useState } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { Card } from "@/components/av/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { actualizarPerfil, fetchPerfil, type PerfilCuenta as Perfil } from "@/lib/api";
import { cerrarSesion, ETIQUETA_ROL, useSesion, type RolCuenta } from "@/lib/sesion";

const CAMPOS: Record<RolCuenta, { clave: string; etiqueta: string; tipo?: string }[]> = {
  comprador: [],
  vendedor: [
    { clave: "procesos", etiqueta: "Procesos que realizas (separados por coma)" },
    { clave: "materiales", etiqueta: "Materiales que manejas (separados por coma)" },
    {
      clave: "tiempo_fabricacion_hrs",
      etiqueta: "Tiempo típico de fabricación (horas)",
      tipo: "number",
    },
    { clave: "tarifa_estimada_usd", etiqueta: "Tarifa estimada (USD)", tipo: "number" },
  ],
  transportista: [
    { clave: "vehiculo", etiqueta: "Marca, modelo y año del vehículo" },
    { clave: "carroceria", etiqueta: "Tipo de carrocería" },
    { clave: "carga_maxima_kg", etiqueta: "Carga máxima (kg)", tipo: "number" },
    { clave: "tipos_carga", etiqueta: "Tipos de carga que transportas" },
    { clave: "restricciones", etiqueta: "Restricciones de carga" },
    { clave: "zona", etiqueta: "Zona de operación" },
  ],
};

export function PerfilCuenta() {
  const { sesion } = useSesion();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [telefono, setTelefono] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!sesion) return;
    let cancelled = false;
    fetchPerfil(sesion.perfilId)
      .then((row) => {
        if (cancelled || !row) return;
        setPerfil(row);
        setTelefono(row.telefono ?? "");
        setValores(
          Object.fromEntries(
            Object.entries(row.datos ?? {}).map(([clave, valor]) => [clave, String(valor ?? "")]),
          ),
        );
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el perfil.");
      });
    return () => {
      cancelled = true;
    };
  }, [sesion?.perfilId]);

  if (!sesion) return null;
  const campos = CAMPOS[sesion.rol];

  async function guardar(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMensaje("");
    setError("");
    try {
      const datos: Record<string, string | number> = {};
      for (const campo of campos) {
        const valor = valores[campo.clave] ?? "";
        datos[campo.clave] = campo.tipo === "number" && valor !== "" ? Number(valor) : valor;
      }
      const nuevo = await actualizarPerfil(sesion!.perfilId, telefono.trim(), datos);
      setPerfil(nuevo);
      setMensaje("Perfil actualizado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el perfil.");
    } finally {
      setBusy(false);
    }
  }

  const etiquetaDocumento = sesion.rol === "transportista" ? "Cédula" : "RIF";

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <Card className="space-y-4">
        <div>
          <p className="text-xs text-muted-foreground">Cuenta de {ETIQUETA_ROL[sesion.rol]}</p>
          <h2 className="mt-1 font-display text-xl font-bold">{perfil?.nombre ?? sesion.nombre}</h2>
        </div>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">{etiquetaDocumento}</dt>
            <dd className="font-medium">{perfil?.documento ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Correo</dt>
            <dd className="break-all font-medium">{perfil?.correo ?? sesion.correo}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Identificador de cuenta</dt>
            <dd className="break-all font-mono text-xs">{sesion.perfilId}</dd>
          </div>
        </dl>
        <Button variant="outline" className="w-full rounded-full" onClick={() => cerrarSesion()}>
          <LogOut />
          Cerrar sesión
        </Button>
      </Card>

      <Card>
        <h3 className="font-display text-lg font-bold">Editar perfil</h3>
        <form className="mt-4 space-y-4" onSubmit={(event) => void guardar(event)}>
          <label className="block text-sm font-medium">
            Teléfono de contacto
            <Input
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="+58 412 000 0000"
              className="mt-2"
            />
          </label>
          {campos.map((campo) => (
            <label key={campo.clave} className="block text-sm font-medium">
              {campo.etiqueta}
              <Input
                type={campo.tipo ?? "text"}
                value={valores[campo.clave] ?? ""}
                onChange={(e) => setValores({ ...valores, [campo.clave]: e.target.value })}
                className="mt-2"
              />
            </label>
          ))}
          {campos.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Los datos de tu planta (sedes y direcciones) se gestionan al crear una solicitud.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-amber">
              {error}
            </p>
          )}
          {mensaje && (
            <p role="status" className="text-sm text-mint">
              {mensaje}
            </p>
          )}
          <Button type="submit" className="rounded-full" disabled={busy}>
            {busy && <LoaderCircle className="av-spin" />}
            Guardar cambios
          </Button>
        </form>
      </Card>
    </div>
  );
}
