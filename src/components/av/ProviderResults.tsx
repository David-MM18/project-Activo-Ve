import { useState } from "react";
import { LoaderCircle, MessageCircle, PackageCheck, Wrench } from "lucide-react";
import { Card } from "@/components/av/ui";
import { ChatModal } from "@/components/av/ChatModal";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import type { Provider } from "@/lib/data";

export interface QuoteRequestCreated {
  solicitudId: string;
  orderCode: string;
  sellerName: string;
  avisoEstado: string;
}

/** Proveedores recuperados del inventario y talleres reales de Supabase. */
export function ProviderResults({
  providers,
  onRequest,
}: {
  providers: Provider[];
  onRequest: (provider: Provider) => Promise<QuoteRequestCreated>;
}) {
  const stock = providers.filter((provider) => provider.kind === "express");
  const fabrication = providers.filter((provider) => provider.kind === "fabricacion");

  return (
    <div className="space-y-8">
      <ProviderSection
        title="Disponible ahora"
        description="Proveedores con unidades en inventario."
        kind="express"
        providers={stock}
        empty="No hay coincidencias en inventario para esta descripción."
        onRequest={onRequest}
      />
      <ProviderSection
        title="Fabricación"
        description="Talleres con procesos o materiales compatibles."
        kind="fabricacion"
        providers={fabrication}
        empty="No encontramos talleres compatibles en los datos disponibles."
        onRequest={onRequest}
      />
    </div>
  );
}

function ProviderSection({
  title,
  description,
  kind,
  providers,
  empty,
  onRequest,
}: {
  title: string;
  description: string;
  kind: Provider["kind"];
  providers: Provider[];
  empty: string;
  onRequest: (provider: Provider) => Promise<QuoteRequestCreated>;
}) {
  const Icon = kind === "express" ? PackageCheck : Wrench;
  return (
    <section>
      <div className="mb-4 flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 rounded-xl p-2",
            kind === "express" ? "bg-primary/10 text-primary" : "bg-mint/10 text-mint",
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-xl font-bold">
            {title} <span className="text-sm text-muted-foreground">({providers.length})</span>
          </h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {providers.length === 0 ? (
        <Card>
          <p className="text-sm text-muted-foreground">{empty}</p>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {providers.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} onRequest={onRequest} />
          ))}
        </div>
      )}
    </section>
  );
}

function ProviderCard({
  provider,
  onRequest,
}: {
  provider: Provider;
  onRequest: (provider: Provider) => Promise<QuoteRequestCreated>;
}) {
  const [busy, setBusy] = useState(false);
  const [request, setRequest] = useState<QuoteRequestCreated | null>(null);
  const [error, setError] = useState("");

  async function requestQuote() {
    setBusy(true);
    setError("");
    try {
      setRequest(await onRequest(provider));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              provider.kind === "express" ? "bg-primary/10 text-primary" : "bg-mint/10 text-mint",
            )}
          >
            {provider.kind === "express" ? "En inventario" : "Puede fabricar"}
          </span>
          <h3 className="mt-3 font-display text-lg font-bold">{provider.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{provider.zone}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            {provider.kind === "express" ? "Precio publicado" : "Tarifa estimada"}
          </p>
          <p className="font-display text-xl font-bold">{formatMoney(provider.priceUsd, "USD")}</p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">{provider.detail}</p>
      <div className="flex flex-wrap gap-2 text-xs">
        {provider.availableQty != null && <InfoPill>Disponible: {provider.availableQty}</InfoPill>}
        <InfoPill>
          {provider.kind === "express" ? provider.eta : `Fabricación: ${provider.eta}`}
        </InfoPill>
        <InfoPill>Ruta se calcula al confirmar</InfoPill>
      </div>

      {request ? (
        <div className="mt-auto space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <p role="status" className="text-sm font-semibold">
            Solicitud {request.orderCode} enviada a {request.sellerName}.
          </p>
          <p className="text-xs text-muted-foreground">
            El chat quedó guardado en la base y aparecerá en la bandeja del vendedor.
            {request.avisoEstado === "pendiente_configuracion"
              ? " El envío de correo/Telegram aún requiere configurar el canal del proveedor."
              : " La notificación externa quedó en cola."}
          </p>
          <ChatModal requestId={request.solicitudId} seller={request.sellerName} role="planta" />
        </div>
      ) : (
        <div className="mt-auto space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void requestQuote()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? (
              <LoaderCircle className="av-spin h-4 w-4" />
            ) : (
              <MessageCircle className="h-4 w-4" />
            )}
            {busy ? "Enviando solicitud…" : "Solicitar chat y presupuesto"}
          </button>
          {error && (
            <p role="alert" className="text-xs text-amber">
              {error}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function InfoPill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">{children}</span>;
}
