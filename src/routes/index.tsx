/**
 * Portada (/). Presenta la plataforma, enlaza a cada tipo de cuenta (/acceso?rol=...)
 * y muestra el mapa del corredor. No tiene panel propio.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell, Card, Kpi } from "@/components/av/ui";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { CorridorLeafletMap } from "@/components/av/CorridorLeafletMap";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "activo-ve · Corredor industrial y logístico" },
      {
        name: "description",
        content:
          "Conecta plantas, talleres y conductores del corredor Puerto Cabello – Valencia – Caracas.",
      },
      { property: "og:title", content: "activo-ve · Corredor industrial y logístico" },
      {
        property: "og:description",
        content:
          "Conecta plantas, talleres y conductores del corredor Puerto Cabello – Valencia – Caracas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const roles = [
  {
    to: "/acceso?rol=comprador",
    t: "Planta",
    d: "Busca repuestos, pide presupuesto a talleres y sigue el envío hasta tu planta.",
  },
  {
    to: "/acceso?rol=vendedor",
    t: "Taller",
    d: "Recibe solicitudes de plantas, responde con precio y plazo, y gestiona tu inventario.",
  },
  {
    to: "/acceso?rol=conductor",
    t: "Transportista",
    d: "Publica tu ruta de retorno con horario y tarifa por hora, y recibe envíos asignados.",
  },
] as const;

function Index() {
  return (
    <Shell>
      <section className="py-10">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Beta · Demo para jurado
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl font-bold leading-tight md:text-6xl">
          Ninguna planta del corredor <span className="text-primary">se detiene</span> por una
          pieza.
        </h1>
      </section>
      <div className="mb-6 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/acceso">
            Acceder al sistema <ArrowRight />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/registro">Crear cuenta</Link>
        </Button>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <Kpi label="Órdenes críticas hoy" value="4" hint="2 express · 2 fabricación" bar={50} />
        <Kpi
          label="Talleres activos"
          value="37"
          hint="Valencia y alrededores"
          bar={74}
          tone="mint"
        />
        <Kpi
          label="Espacio de retorno libre"
          value="130%"
          hint="Suma de 3 camiones en ruta"
          bar={65}
          tone="amber"
        />
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {roles.map((r) => (
          <a key={r.to} href={r.to}>
            <Card className="h-full transition hover:ring-2 hover:ring-primary">
              <h3 className="font-display text-2xl font-bold">{r.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{r.d}</p>
              <p className="mt-6 text-sm font-semibold text-primary">Iniciar sesión →</p>
            </Card>
          </a>
        ))}
      </div>
      <section className="mt-10">
        <p className="mb-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">El corredor</p>
        <h2 className="mb-4 font-display text-2xl font-bold">
          Puerto Cabello · Valencia · Caracas
        </h2>
        <CorridorLeafletMap className="h-[360px] sm:h-[420px]" />
      </section>
    </Shell>
  );
}
