/**
 * Conversación con el proveedor de una solicitud (Dialog de escritorio, Drawer en móvil,
 * ambos de Base UI). Lee y escribe en la tabla mensajes_chat y se actualiza en vivo con
 * Supabase Realtime (canal por solicitud). Requiere requestId: sin solicitud no escribe.
 */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import {
  contarMensajesNuevos,
  enviarMensajeChat,
  fetchMensajesChat,
  type ChatMessage,
} from "@/lib/api";
import { marcarChatLeido, suscribirLecturas, ultimaLectura } from "@/lib/chat-leidos";
import { getSupabase } from "@/lib/supabase";

type Message = {
  id: string;
  from: "planta" | "vendedor" | "sistema";
  text: string;
  time: string;
};

function toMessage(row: ChatMessage): Message {
  return {
    id: row.id,
    from: row.remitente_rol,
    text: row.contenido,
    time: new Date(row.created_at).toLocaleTimeString("es-VE", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

/** Chat persistente de la solicitud de presupuesto (Dialog escritorio / Drawer móvil). */
export function ChatModal({
  label = "Abrir conversación",
  title = "Conversación de presupuesto",
  seller = "Proveedor",
  requestId,
  role = "planta",
  senderName = "Alimentos del Centro C.A.",
}: {
  label?: string;
  title?: string;
  seller?: string;
  requestId?: string;
  role?: "planta" | "vendedor";
  senderName?: string;
}) {
  const [open, setOpen] = useState(false);
  // Mensajes del otro lado que llegaron después de la última vez que se abrió el chat.
  const [nuevos, setNuevos] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const isMobile = useIsMobile();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Contador de no leídos: se actualiza al llegar un mensaje y al abrir o leer el chat.
  useEffect(() => {
    if (!requestId) return;
    let cancelled = false;
    const refrescar = () => {
      contarMensajesNuevos(requestId, role, ultimaLectura(requestId, role))
        .then((total) => {
          if (!cancelled) setNuevos(total);
        })
        .catch(() => undefined);
    };
    refrescar();
    const supabase = getSupabase();
    const canal = supabase
      ?.channel(`chat-aviso-${requestId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "mensajes_chat",
          filter: `solicitud_id=eq.${requestId}`,
        },
        refrescar,
      )
      .subscribe();
    const dejarDeEscuchar = suscribirLecturas(refrescar);
    return () => {
      cancelled = true;
      dejarDeEscuchar();
      if (supabase && canal) void supabase.removeChannel(canal);
    };
  }, [requestId, role]);

  useEffect(() => {
    if (open && requestId) marcarChatLeido(requestId, role);
  }, [open, requestId, role]);

  useEffect(() => {
    if (!open || !requestId) return;
    let cancelled = false;
    setLoadingMessages(true);
    setError("");
    fetchMensajesChat(requestId)
      .then((rows) => {
        if (!cancelled) setMessages(rows.map(toMessage));
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "No se pudo cargar el chat.");
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    const supabase = getSupabase();
    const channel = supabase
      ?.channel(`chat-${requestId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "mensajes_chat",
          filter: `solicitud_id=eq.${requestId}`,
        },
        (payload) => {
          const incoming = toMessage(payload.new as ChatMessage);
          setMessages((current) =>
            current.some((message) => message.id === incoming.id)
              ? current
              : [...current, incoming],
          );
          // Con el chat abierto, el mensaje ya se está viendo: no cuenta como no leído.
          marcarChatLeido(requestId, role);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [open, requestId]);

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [open, messages]);

  async function send() {
    const content = draft.trim();
    if (!requestId || !content || sending) return;
    setSending(true);
    setError("");
    try {
      const saved = await enviarMensajeChat(requestId, role, senderName, content);
      const message = toMessage(saved);
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? current : [...current, message],
      );
      setDraft("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  }

  const trigger: ReactElement = (
    <Button
      type="button"
      variant="outline"
      className="w-full rounded-full sm:w-auto"
      disabled={!requestId}
    >
      <MessageCircle className="h-4 w-4" />
      {label}
      {nuevos > 0 && (
        <span
          aria-label={`${nuevos} mensajes nuevos`}
          className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground"
        >
          {nuevos}
        </span>
      )}
    </Button>
  );

  const conversation = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        {loadingMessages && <p className="text-sm text-muted-foreground">Cargando conversación…</p>}
        {!loadingMessages && messages.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Escribe para acordar disponibilidad, precio y plazo de entrega.
          </p>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "max-w-[85%] rounded-2xl px-4 py-2 text-sm",
              message.from === role
                ? "ml-auto bg-primary text-primary-foreground"
                : message.from === "sistema"
                  ? "mx-auto bg-secondary text-center text-xs"
                  : "bg-muted",
            )}
          >
            {message.text}
            <span className="ml-2 text-[10px] opacity-60">{message.time}</span>
          </div>
        ))}
        {error && (
          <p role="alert" className="text-xs text-amber">
            {error}
          </p>
        )}
      </div>
      <div className="flex gap-2 border-t p-3">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void send();
          }}
          placeholder="Escribe un mensaje…"
          disabled={!requestId || sending}
          className="min-w-0 flex-1 rounded-full bg-muted px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
        />
        <Button
          type="button"
          size="icon"
          className="rounded-full"
          aria-label="Enviar mensaje"
          disabled={!requestId || sending || !draft.trim()}
          onClick={() => void send()}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Trigger render={trigger} />
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-50 bg-black/80" />
          <Drawer.Popup className="chat-drawer-popup fixed inset-x-0 bottom-0 z-50 border-t bg-background">
            <Drawer.Content className="flex h-[85vh] flex-col">
              <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-muted" />
              <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
                <div className="min-w-0">
                  <Drawer.Title className="text-left font-display text-lg font-bold">
                    {title}
                  </Drawer.Title>
                  <Drawer.Description className="text-left text-xs text-muted-foreground">
                    {seller}
                  </Drawer.Description>
                </div>
                <Drawer.Close
                  render={
                    <Button type="button" size="icon" variant="ghost" aria-label="Cerrar">
                      <X className="h-4 w-4" />
                    </Button>
                  }
                />
              </div>
              {conversation}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/80" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 flex h-[80vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-background shadow-lg">
          <div className="flex items-center justify-between gap-3 border-b p-4">
            <div className="min-w-0">
              <Dialog.Title className="text-left font-display text-lg font-bold">
                {title}
              </Dialog.Title>
              <Dialog.Description className="text-left text-xs text-muted-foreground">
                {seller}
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <Button type="button" size="icon" variant="ghost" aria-label="Cerrar">
                  <X className="h-4 w-4" />
                </Button>
              }
            />
          </div>
          {conversation}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
