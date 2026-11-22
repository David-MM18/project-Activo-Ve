import { useEffect, useRef, useState, type ReactElement } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { chat as seedChat } from "@/lib/data";
import { cn } from "@/lib/utils";

type Message = { from: "planta" | "vendedor"; text: string; time: string };

const SEED_MESSAGES: Message[] = seedChat as Message[];

/**
 * Chat con el taller en un modal base (Base UI): Dialog centrado en escritorio y
 * Drawer inferior (bottom sheet) en móvil. Reutiliza el modelo de mensajes de
 * `@/lib/data` y mantiene el estado en memoria (beta).
 */
export function ChatModal({
  label = "Abrir chat con el taller",
  title = "Chat con el taller",
  seller = "Tornería Hermanos Pérez",
}: {
  label?: string;
  title?: string;
  seller?: string;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(SEED_MESSAGES);
  const [draft, setDraft] = useState("");
  const isMobile = useIsMobile();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [open, messages]);

  function send() {
    const text = draft.trim();
    if (!text) return;
    const time = new Date().toLocaleTimeString("es-VE", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setMessages((old) => [...old, { from: "planta", text, time }]);
    setDraft("");
  }

  const trigger: ReactElement = (
    <Button type="button" variant="outline" className="w-full rounded-full sm:w-auto">
      <MessageCircle className="h-4 w-4" />
      {label}
    </Button>
  );

  const messagesList = (
    <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
      {messages.map((m, i) => (
        <div
          key={i}
          className={cn(
            "max-w-[85%] rounded-2xl px-4 py-2 text-sm",
            m.from === "planta"
              ? "ml-auto bg-primary text-primary-foreground"
              : "bg-muted",
          )}
        >
          {m.text}
          <span className="ml-2 text-[10px] opacity-60">{m.time}</span>
        </div>
      ))}
    </div>
  );

  const composer = (
    <div className="flex gap-2 border-t p-3">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
        placeholder="Escribe al taller…"
        className="min-w-0 flex-1 rounded-full bg-muted px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary"
      />
      <Button
        type="button"
        size="icon"
        className="rounded-full"
        aria-label="Enviar"
        onClick={send}
      >
        <Send className="h-4 w-4" />
      </Button>
    </div>
  );

  const body = (
    <div className="flex min-h-0 flex-1 flex-col">
      {messagesList}
      {composer}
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
              {body}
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
          {body}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
