import { useState } from "react";
import { Card } from "@/components/av/ui";
import { ChatModal } from "@/components/av/ChatModal";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import type { Provider } from "@/lib/data";

/**
 * Resultado de "Nueva orden crítica": varios proveedores en contenedores,
 * separados en Express (tienen la pieza) y Fabricación (la pueden construir).
 * Cada tarjeta muestra detalles y permite abrir el chat para negociar.
 */
export function ProviderResults({ providers }: { providers: Provider[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const express = providers.filter((p) => p.kind === "express");
  const fabricacion = providers.filter((p) => p.kind === "fabricacion");

  return (
    <div className="space-y-6">
      <Section
        title="Express · tienen la pieza"
        tone="primary"
        items={express}
        empty="Ningún proveedor tiene la pieza en stock."
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
      <Section
        title="Fabricación · la pueden construir"
        tone="mint"
        items={fabricacion}
        empty="Ningún taller puede fabricarla ahora."
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
    </div>
  );
}

function Section({
  title,
  tone,
  items,
  empty,
  selectedId,
  onSelect,
}: {
  title: string;
  tone: "primary" | "mint";
  items: Provider[];
  empty: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <p className={cn("mb-3 text-sm font-semibold", tone === "primary" ? "text-primary" : "text-mint")}>
        {title} · {items.length}
      </p>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((p) => (
            <ProviderCard
              key={p.id}
              provider={p}
              selected={selectedId === p.id}
              onSelect={() => onSelect(p.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ProviderCard({
  provider: p,
  selected,
  onSelect,
}: {
  provider: Provider;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <Card className={cn("flex flex-col", selected && "ring-2 ring-primary")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              p.kind === "express" ? "bg-primary text-primary-foreground" : "bg-mint text-primary-foreground",
            )}
          >
            {p.kind === "express" ? "Tiene la pieza" : "Fabricación"}
          </span>
          <h3 className="mt-2 font-display text-lg font-bold">{p.name}</h3>
          <p className="text-xs text-muted-foreground">{p.zone} · {p.distance} · ★ {p.rating}</p>
        </div>
        <span className="shrink-0 font-display text-xl font-bold">{formatMoney(p.priceUsd, "USD")}</span>
      </div>
      <p className="mt-3 text-sm">{p.detail}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {p.kind === "express" ? `Llega en ${p.eta}` : `Lo tienen listo en ${p.eta}`}
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <ChatModal seller={p.name} label="Abrir chat" />
        <button
          type="button"
          onClick={onSelect}
          className={cn(
            "shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground",
          )}
        >
          {selected ? "Seleccionado ✓" : "Seleccionar"}
        </button>
      </div>
    </Card>
  );
}
