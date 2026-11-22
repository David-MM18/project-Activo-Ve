/**
 * Sesión de entrega en memoria (proveedor de contexto). Guarda las rutas del transportista
 * durante la visita; no se persiste en la base.
 */
import {
  createContext,
  useContext,
  useReducer,
  useState,
  type ReactNode,
  type Dispatch,
} from "react";
import {
  initialJourney,
  journeyReducer,
  type DriverJourney,
  type JourneyAction,
} from "@/lib/driver-routes";

type Session = {
  journey: DriverJourney;
  dispatch: Dispatch<JourneyAction>;
  evidence: Record<string, File>;
  attach: (routeId: string, file: File | null) => void;
};
const DeliveryContext = createContext<Session | null>(null);

export function DeliverySession({ children }: { children: ReactNode }) {
  const [journey, dispatch] = useReducer(journeyReducer, undefined, initialJourney);
  const [evidence, setEvidence] = useState<Record<string, File>>({});
  function attach(routeId: string, file: File | null) {
    setEvidence((previous) => {
      const next = { ...previous };
      if (file) next[routeId] = file;
      else delete next[routeId];
      return next;
    });
  }
  return (
    <DeliveryContext.Provider value={{ journey, dispatch, evidence, attach }}>
      {children}
    </DeliveryContext.Provider>
  );
}
export function useDeliverySession() {
  const session = useContext(DeliveryContext);
  if (!session) throw new Error("DeliverySession is required");
  return session;
}
