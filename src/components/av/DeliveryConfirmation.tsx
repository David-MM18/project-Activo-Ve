/**
 * Confirmación de entrega por QR (flujo de la beta, en memoria): el conductor muestra el QR
 * y el comprador lo valida junto con la evidencia y la firma de recepción.
 */
import { useEffect, useRef, useState } from "react";
import { Camera, Download, FileCheck, LoaderCircle, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { deliveryQr, validDeliveryProof, type DeliveryProof } from "@/lib/delivery-proof";
import type { DriverRoute } from "@/lib/driver-routes";
import { useDeliverySession } from "@/components/av/DeliverySession";

export function DeliveryConfirmation({
  route,
  canComplete,
  role,
}: {
  route: DriverRoute;
  canComplete: boolean;
  role: "conductor" | "comprador";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="w-full rounded-full" onClick={() => setOpen(true)}>
        <FileCheck />
        {role === "comprador"
          ? "Escanear QR del conductor"
          : canComplete
            ? "Foto y QR de entrega"
            : "Nota de entrega"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogTitle>Nota de entrega · {route.id}</DialogTitle>
          <DialogDescription>
            {route.from} → {route.to} · Beta: firma simulada, sin verificación de identidad ni
            almacenamiento.
          </DialogDescription>
          {open && (
            <DeliveryForm
              key={route.id}
              route={route}
              role={role}
              canComplete={canComplete}
              onComplete={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeliveryForm({
  route,
  canComplete,
  role,
  onComplete,
}: {
  route: DriverRoute;
  canComplete: boolean;
  role: "conductor" | "comprador";
  onComplete: () => void;
}) {
  const { evidence: attachments, attach, dispatch } = useDeliverySession();
  const [qrImage, setQrImage] = useState("");
  const evidence = attachments[route.id];
  const [scanned, setScanned] = useState("");
  const [receiver, setReceiver] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const qrValue = deliveryQr(route.id);
  const proof: DeliveryProof = {
    routeId: route.id,
    evidenceName: evidence?.name ?? "",
    qr: scanned,
    receiver,
    consent,
    signerRole: role,
  };

  useEffect(() => {
    let disposed = false;
    import("qrcode")
      .then((module) => module.toDataURL(qrValue, { width: 240, margin: 2 }))
      .then((image) => {
        if (!disposed) setQrImage(image);
      })
      .catch(() => {
        if (!disposed) setError("No se pudo generar el QR.");
      });
    return () => {
      disposed = true;
    };
  }, [qrValue]);

  function acceptQr(value: string) {
    if (value !== qrValue) {
      setError("Este QR no corresponde a esta entrega.");
      return;
    }
    setScanned(value);
    setError("");
    setCamera(false);
  }

  useEffect(() => {
    if (!camera) return;
    let disposed = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    async function start() {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (disposed) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = media;
        const element = video.current;
        if (!element) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        element.srcObject = media;
        await element.play();
        const { default: readQr } = await import("jsqr");
        if (disposed) return;
        const canvas = document.createElement("canvas");
        timer = setInterval(() => {
          if (disposed || !element.videoWidth) return;
          canvas.width = element.videoWidth;
          canvas.height = element.videoHeight;
          const context = canvas.getContext("2d");
          if (!context) return;
          context.drawImage(element, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = readQr(pixels.data, pixels.width, pixels.height);
          if (result) acceptQr(result.data);
        }, 400);
      } catch {
        if (!disposed) {
          setError("No se pudo abrir la cámara. Puedes cargar una imagen del QR.");
          setCamera(false);
        }
      }
    }
    void start();
    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
  }, [camera, qrValue]);

  async function scanImage(file: File | undefined) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) {
        bitmap.close();
        return;
      }
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const { default: readQr } = await import("jsqr");
      const result = readQr(pixels.data, pixels.width, pixels.height);
      if (!result) {
        setError("No se encontró un QR legible en la imagen.");
        return;
      }
      acceptQr(result.data);
    } catch {
      setError("No se pudo leer la imagen del QR.");
    }
  }

  return (
    <div className="space-y-4">
      {role === "conductor" && (
        <div className="flex flex-col items-center gap-2 border-b border-border pb-4">
          {qrImage ? (
            <img src={qrImage} alt={`QR de entrega ${route.id}`} width={200} height={200} />
          ) : (
            <LoaderCircle className="av-spin h-8 w-8" />
          )}
          {qrImage && (
            <Button asChild variant="outline" size="sm">
              <a href={qrImage} download={`nota-entrega-${route.id}-qr.png`}>
                <Download />
                Descargar QR de la nota
              </a>
            </Button>
          )}
          {qrImage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Nota ${route.id}</title><body><h1>activo-ve · Nota de entrega</h1><p>Beta · Documento de ejemplo, sin firma verificada</p><p>${route.id} · ${route.from} → ${route.to}</p><p>Conductor: ${route.driver}</p><img src="${qrImage}" alt="QR de entrega"><p>Recepción: __________________ Firma: __________________</p></body></html>`;
                const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
                const link = document.createElement("a");
                link.href = url;
                link.download = `nota-entrega-${route.id}.html`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              <Download />
              Descargar nota de entrega
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {route.id} · {route.driver} · {route.from} → {route.to}
          </p>
        </div>
      )}
      {canComplete ? (
        <>
          {role === "conductor" && (
            <label className="block space-y-2 text-sm font-semibold">
              Foto o nota de entrega
              <Input
                type="file"
                aria-label="Foto o nota de entrega"
                accept="image/*,application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) {
                    attach(route.id, null);
                    return;
                  }
                  if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
                    attach(route.id, null);
                    setError("Selecciona una foto o una nota en PDF.");
                    return;
                  }
                  attach(route.id, file);
                  setError("");
                }}
              />
            </label>
          )}
          {evidence && <p className="break-all text-xs text-mint">Adjunto: {evidence.name}</p>}
          {role === "comprador" ? (
            <>
              {!evidence && (
                <p className="text-sm text-amber">
                  Pendiente: el conductor debe adjuntar foto o nota de entrega.
                </p>
              )}
              {scanned ? (
                <p role="status" className="text-sm text-mint">
                  QR de {route.id} leído correctamente
                </p>
              ) : (
                <div className="space-y-3">
                  <Button variant="outline" onClick={() => setCamera((value) => !value)}>
                    <Camera />
                    {camera ? "Cerrar cámara" : "Escanear QR con cámara"}
                  </Button>
                  {camera && (
                    <video
                      ref={video}
                      muted
                      playsInline
                      className="aspect-video w-full rounded-lg bg-muted"
                    />
                  )}
                  <label className="block space-y-2 text-sm">
                    <span className="flex items-center gap-2">
                      <QrCode className="h-4 w-4" />
                      Imagen del QR
                    </span>
                    <Input
                      type="file"
                      accept="image/*"
                      aria-label="Imagen del QR"
                      onChange={(event) => {
                        void scanImage(event.target.files?.[0]);
                      }}
                    />
                  </label>
                </div>
              )}
              <label className="block space-y-2 text-sm font-semibold">
                Nombre del comprador que recibe
                <Input
                  aria-label="Nombre del comprador que recibe"
                  value={receiver}
                  onChange={(event) => setReceiver(event.target.value)}
                  disabled={!scanned}
                />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={!scanned}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 accent-primary"
                />
                Confirmo la recepción y firmo esta entrega (simulación beta).
              </label>
              <Button
                className="w-full"
                disabled={!validDeliveryProof(route.id, proof)}
                onClick={() => {
                  dispatch({ type: "complete", proof });
                  onComplete();
                }}
              >
                <FileCheck />
                Firmar y confirmar entrega
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              El comprador escanea este QR para confirmar y firmar la recepción.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          En cola · Pendiente de terminar la entrega anterior.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
    </div>
  );
}
