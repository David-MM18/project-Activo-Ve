import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, CircleDollarSign, CreditCard, LoaderCircle, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney, sampleRate } from "@/lib/currency";
import { paymentMethods, validatePaymentReference, type PaymentMethod } from "@/lib/payment";
import { cn } from "@/lib/utils";

const icons = { transferencia: Building2, zelle: CircleDollarSign, paypal: CreditCard, binance: Wallet };

export function Payment({ orderId }: { orderId: string }) {
  const [method, setMethod] = useState<PaymentMethod>("transferencia");
  const [reference, setReference] = useState("");
  const [status, setStatus] = useState<"editing" | "loading" | "submitted">("editing");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const selected = paymentMethods.find((item) => item.id === method);
  if (!selected) return null;

  if (status === "submitted") return (
    <div className="av-enter flex flex-col items-center gap-3 py-6 text-center" role="status">
      <CheckCircle2 className="h-10 w-10 text-mint" />
      <h3 className="font-display text-xl font-bold">Pago reportado · Demo</h3>
      <p className="text-sm text-muted-foreground">{orderId} · {selected.label} · Referencia: {reference.trim()}</p>
      <p className="text-xs text-muted-foreground">Pendiente de verificación del vendedor. No se ha procesado ni guardado un pago real.</p>
      <Button variant="outline" onClick={() => setStatus("editing")}><ArrowLeft /> Volver al pago</Button>
    </div>
  );

  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (!validatePaymentReference(reference) || status === "loading") return;
      setStatus("loading");
      timer.current = setTimeout(() => setStatus("submitted"), 900);
    }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-bold">Método de pago</h3>
        <span className="text-xs text-muted-foreground">{orderId} · F-0098</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Métodos de pago">
        {paymentMethods.map((item) => {
          const Icon = icons[item.id];
          return <Button key={item.id} type="button" variant="outline" disabled={status === "loading"} aria-pressed={method === item.id} onClick={() => { setMethod(item.id); setReference(""); }} className={cn("h-14 justify-start whitespace-normal text-left", method === item.id && "border-primary bg-primary/10 text-primary")}><Icon />{item.label}</Button>;
        })}
      </div>
      <div key={method} className="av-enter border-y border-border py-4">
        <p className="text-xs text-muted-foreground">Monto a pagar</p>
        <p className="mt-1 font-display text-2xl font-bold">{formatMoney(420, selected.currency)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{sampleRate.source} · {sampleRate.date} · Bs {sampleRate.bsPerUsd} / USD</p>
        <p className="mt-4 text-sm">{selected.detail}</p>
        <p className="mt-1 text-xs text-amber">Datos pendientes del taller · beta sin cobros reales</p>
      </div>
      <label className="block text-sm">Referencia o comprobante
        <input value={reference} disabled={status === "loading"} onChange={(e) => setReference(e.target.value)} required maxLength={100} placeholder="Número de operación" className="mt-2 w-full rounded-lg border border-input bg-muted px-3 py-2.5 outline-none focus:ring-2 focus:ring-ring" />
      </label>
      <Button className="w-full" type="submit" disabled={!validatePaymentReference(reference) || status === "loading"}>
        {status === "loading" ? <><LoaderCircle className="av-spin" /> Registrando…</> : "Reportar pago · Demo"}
      </Button>
    </form>
  );
}