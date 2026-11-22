/**
 * Control de acceso por tipo de cuenta en la interfaz.
 *  - RequiereSesion: envuelve un panel; si no hay sesión del tipo correcto muestra el aviso
 *    con "Iniciar sesión" / "Crear cuenta" y el acceso directo de demostración (lib/demo-accounts.ts).
 *  - UsuarioActual: nombre y botón "Salir" (o "Acceder") en la cabecera de las vistas.
 */
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/av/ui";
import { iniciarSesionCuenta } from "@/lib/api";
import { CUENTAS_DEMO, type RolDemo } from "@/lib/demo-accounts";
import {
  cerrarSesion,
  ETIQUETA_ROL,
  guardarSesion,
  useSesion,
  type RolCuenta,
  type Sesion,
} from "@/lib/sesion";

/** Cuenta de demostración de cada tipo de cuenta de la base (transportista = conductor). */
const DEMO_POR_ROL: Record<RolCuenta, RolDemo> = {
  comprador: "comprador",
  vendedor: "vendedor",
  transportista: "conductor",
};

/** Muestra la vista solo si la cuenta iniciada es del tipo que la usa. */
export function RequiereSesion({
  rol,
  titulo,
  children,
}: {
  rol: RolCuenta;
  titulo: string;
  children: ReactNode;
}) {
  const { sesion, listo } = useSesion();
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState("");
  if (!listo) return <p className="py-16 text-center text-sm text-muted-foreground">Cargando…</p>;
  if (sesion && sesion.rol === rol) return <>{children}</>;

  // Acceso directo de demostración: entra con la cuenta de demostración de este tipo.
  async function entrarDemo() {
    setEntrando(true);
    setError("");
    try {
      const cuenta = CUENTAS_DEMO[DEMO_POR_ROL[rol]];
      const entrada = await iniciarSesionCuenta(cuenta.correo, cuenta.password);
      guardarSesion({
        perfilId: entrada.perfil_id,
        rol: entrada.rol,
        nombre: entrada.nombre,
        correo: entrada.correo,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo entrar.");
    } finally {
      setEntrando(false);
    }
  }

  return (
    <Card className="mx-auto mt-10 max-w-lg space-y-4 p-6 text-center">
      <h2 className="font-display text-xl font-bold">{titulo}</h2>
      <p className="text-sm text-muted-foreground">
        {sesion
          ? `Estás conectado como ${ETIQUETA_ROL[sesion.rol]}. Esta vista es para cuentas de ${ETIQUETA_ROL[rol]}.`
          : `Para ver esta vista inicia sesión con tu cuenta de ${ETIQUETA_ROL[rol]}.`}
      </p>
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        {sesion ? (
          <Button variant="outline" onClick={() => cerrarSesion()}>
            Cambiar de cuenta
          </Button>
        ) : (
          <>
            <Button asChild>
              <Link to="/acceso" search={{ rol }}>
                Iniciar sesión
              </Link>
            </Button>
            <Button variant="outline" disabled={entrando} onClick={() => void entrarDemo()}>
              {entrando ? "Entrando…" : "Acceso directo de demostración"}
            </Button>
          </>
        )}
        <Button asChild variant="outline">
          <Link to="/registro">Crear cuenta</Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
    </Card>
  );
}

/** Nombre de la cuenta activa y salida. Sustituye la barra de roles. */
export function UsuarioActual() {
  const { sesion, listo } = useSesion();
  if (!listo) return null;
  if (!sesion) {
    return (
      <Button asChild variant="outline" className="rounded-full">
        <Link to="/acceso">Acceder</Link>
      </Button>
    );
  }
  return <SesionActiva sesion={sesion} />;
}

function SesionActiva({ sesion }: { sesion: Sesion }) {
  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-[180px] truncate text-sm text-muted-foreground sm:inline">
        {sesion.rol === "transportista" ? "Cuenta de transportista" : sesion.nombre}
      </span>
      <Button variant="outline" className="rounded-full" onClick={() => cerrarSesion()}>
        <LogOut />
        Salir
      </Button>
    </div>
  );
}
