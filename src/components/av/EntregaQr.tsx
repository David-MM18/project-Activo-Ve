/**
 * Entrega con código QR (envíos en camino).
 *  - QrEntregaConductor: el transportista genera el código de entrega y lo muestra como QR.
 *    Cada código nuevo reemplaza al anterior.
 *  - EscanerEntrega: el comprador escanea el QR con la cámara (jsQR) o escribe el código.
 *    La base confirma la entrega (confirmar_entrega).
 *  - DatosTransportista: nombre, teléfono, vehículo y placa del transportista asignado.
 *
 * El contenido del QR es "AVE-ENTREGA|<envio_id>|<codigo>". El código se guarda como huella
 * (SHA-256) en la base, así que el comprador no puede verlo antes de escanearlo.
 */
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { Camera, LoaderCircle, QrCode, RefreshCw, Truck } from "lucide-react";
import { Card } from "@/components/av/ui";
import { Button } from "@/components/ui/button";
import {
  confirmarEntrega,
  fetchTransportistaDeEnvio,
  generarCodigoEntrega,
  type ShipmentRow,
  type TransportistaEnvio,
} from "@/lib/api";

const PREFIJO_QR = "AVE-ENTREGA";

/** Texto del QR: prefijo, envío y código, separados por "|". */
function contenidoQr(envioId: string, codigo: string): string {
  return `${PREFIJO_QR}|${envioId}|${codigo}`;
}

/** Lee el QR escaneado. Devuelve el código si es de este envío, o un mensaje de error. */
function leerQr(texto: string, envioId: string): { codigo: string } | { error: string } {
  const [prefijo, idEnvio, codigo] = texto.split("|");
  if (prefijo !== PREFIJO_QR || !codigo) return { error: "Este QR no es de entrega de Activo VE." };
  if (idEnvio !== envioId) return { error: "Este QR corresponde a otro envío." };
  return { codigo };
}

/** Transportista: muestra el QR de entrega del envío. */
export function QrEntregaConductor({ envio, fleteId }: { envio: ShipmentRow; fleteId: string }) {
  const [codigo, setCodigo] = useState("");
  const [imagen, setImagen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generar() {
    setBusy(true);
    setError("");
    try {
      const { codigo: nuevo } = await generarCodigoEntrega(envio.id, fleteId);
      setImagen(await QRCode.toDataURL(contenidoQr(envio.id, nuevo), { width: 260, margin: 1 }));
      setCodigo(nuevo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo generar el código.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <h4 className="font-semibold">Entrega al comprador</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          Muestra este QR a la planta cuando llegues. Cada vez que lo generas, el código anterior
          deja de valer.
        </p>
      </div>
      {imagen ? (
        <div className="flex flex-col items-center gap-3">
          <img src={imagen} alt="QR de entrega" className="h-64 w-64 rounded-xl bg-white p-2" />
          <p className="text-sm">
            Código para escribir a mano:{" "}
            <strong className="font-mono tracking-widest">{codigo}</strong>
          </p>
        </div>
      ) : null}
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
      <Button className="rounded-full" disabled={busy} onClick={() => void generar()}>
        {busy ? <LoaderCircle className="av-spin" /> : imagen ? <RefreshCw /> : <QrCode />}
        {imagen ? "Generar un código nuevo" : "Mostrar QR de entrega"}
      </Button>
    </Card>
  );
}

/** Comprador: escanea el QR del transportista o escribe el código, y confirma la entrega. */
export function EscanerEntrega({
  envio,
  onEntregado,
}: {
  envio: ShipmentRow;
  onEntregado: () => void;
}) {
  const [escaneando, setEscaneando] = useState(false);
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);

  // Cámara: mientras "escaneando" sea verdadero, lee cuadros hasta encontrar un QR.
  useEffect(() => {
    if (!escaneando) return;
    let detenido = false;
    let cuadro = 0;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((flujo) => {
        if (detenido) {
          flujo.getTracks().forEach((pista) => pista.stop());
          return;
        }
        stream = flujo;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = flujo;
        void video.play();
        const leer = () => {
          if (detenido) return;
          if (video.readyState < 2 || video.videoWidth === 0) {
            cuadro = requestAnimationFrame(leer);
            return;
          }
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imagen = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const qr = jsQR(imagen.data, imagen.width, imagen.height);
          if (qr) {
            setEscaneando(false);
            void confirmar(qr.data);
            return;
          }
          cuadro = requestAnimationFrame(leer);
        };
        cuadro = requestAnimationFrame(leer);
      })
      .catch(() => {
        setEscaneando(false);
        setError("No se pudo usar la cámara. Revisa el permiso o escribe el código a mano.");
      });

    return () => {
      detenido = true;
      cancelAnimationFrame(cuadro);
      stream?.getTracks().forEach((pista) => pista.stop());
    };
    // confirmar cambia en cada render; el efecto solo depende de si se escanea.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escaneando]);

  async function confirmar(texto: string) {
    const lectura = leerQr(texto, envio.id);
    if ("error" in lectura) {
      setError(lectura.error);
      return;
    }
    await enviar(lectura.codigo);
  }

  async function enviar(codigo: string) {
    setBusy(true);
    setError("");
    try {
      await confirmarEntrega(envio.id, codigo);
      onEntregado();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo confirmar la entrega.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h4 className="font-semibold">Confirmar entrega</h4>
        <p className="mt-1 text-xs text-muted-foreground">
          Cuando llegue el transportista, escanea el QR que te muestra. Si la cámara no funciona,
          escribe el código de 8 caracteres.
        </p>
      </div>
      {escaneando ? (
        <div className="space-y-3">
          <video
            ref={videoRef}
            muted
            playsInline
            className="aspect-square w-full max-w-sm rounded-xl bg-black object-cover"
          />
          <Button variant="outline" className="rounded-full" onClick={() => setEscaneando(false)}>
            Cancelar escaneo
          </Button>
        </div>
      ) : (
        <Button
          className="rounded-full"
          disabled={busy}
          onClick={() => {
            setError("");
            setEscaneando(true);
          }}
        >
          {busy ? <LoaderCircle className="av-spin" /> : <Camera />}
          Escanear QR del transportista
        </Button>
      )}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          if (manual.trim()) void enviar(manual.trim());
        }}
      >
        <input
          value={manual}
          onChange={(event) => setManual(event.target.value.toUpperCase())}
          maxLength={8}
          placeholder="Código de 8 caracteres"
          aria-label="Código de entrega"
          className="min-w-0 flex-1 rounded-xl border border-input bg-card px-3 py-2.5 font-mono tracking-widest outline-none focus:ring-2 focus:ring-ring"
        />
        <Button variant="outline" className="rounded-full" disabled={busy || manual.trim() === ""}>
          Confirmar con código
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
    </Card>
  );
}

/** Comprador: datos del transportista asignado (sin capacidad ni documento). */
export function DatosTransportista({ envioId }: { envioId: string }) {
  const [datos, setDatos] = useState<TransportistaEnvio | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setError("");
    fetchTransportistaDeEnvio(envioId)
      .then((info) => {
        if (!cancelado) setDatos(info);
      })
      .catch((cause: unknown) => {
        if (!cancelado)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el transportista.");
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [envioId]);

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Truck className="h-4 w-4 text-primary" />
        <h4 className="font-semibold">Transportista asignado</h4>
      </div>
      {cargando && <p className="text-sm text-muted-foreground">Cargando datos…</p>}
      {error && (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      )}
      {!cargando && !error && !datos && (
        <p className="text-sm text-muted-foreground">
          Este envío aún no tiene transporte asignado.
        </p>
      )}
      {datos && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">Conductor</dt>
            <dd className="mt-1 font-semibold">{datos.nombre}</dd>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">Teléfono</dt>
            <dd className="mt-1 font-semibold">{datos.telefono ?? "No indicado"}</dd>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">Vehículo</dt>
            <dd className="mt-1 font-semibold">{datos.vehiculo ?? "No indicado"}</dd>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">Placa y carrocería</dt>
            <dd className="mt-1 font-semibold">
              {datos.placa ?? "Sin placa"}
              {datos.carroceria ? ` · ${datos.carroceria}` : ""}
            </dd>
          </div>
        </dl>
      )}
    </Card>
  );
}
