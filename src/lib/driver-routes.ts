/**
 * Estado en memoria de las rutas del transportista para el flujo de entregas de la beta:
 * ruta activa, cola y completadas. Lo consume la confirmación de entrega por QR.
 */
import { routes } from "@/lib/data";
import { validDeliveryProof, type DeliveryProof } from "@/lib/delivery-proof";

export type DriverRoute = (typeof routes)[number];
export type DriverJourney = {
  active: DriverRoute | null;
  queue: DriverRoute[];
  completed: DriverRoute[];
  proofs: DeliveryProof[];
};
export type JourneyAction =
  { type: "accept"; route: DriverRoute } | { type: "complete"; proof?: DeliveryProof };

export function initialJourney(): DriverJourney {
  return {
    active: routes.find((route) => route.id === "R-118") ?? null,
    queue: [],
    completed: [],
    proofs: [],
  };
}

export function acceptanceBlock(journey: DriverJourney, route: DriverRoute): string | null {
  if (journey.active?.id === route.id) return "En curso";
  if (journey.queue.some((item) => item.id === route.id)) return "Ya está en cola";
  if (journey.completed.some((item) => item.id === route.id)) return "Entregada";
  const previous = journey.queue.at(-1) ?? journey.active;
  if (previous && previous.to !== route.from) return `Origen requerido: ${previous.to}`;
  return null;
}

export function journeyReducer(journey: DriverJourney, action: JourneyAction): DriverJourney {
  if (action.type === "accept") {
    if (acceptanceBlock(journey, action.route)) return journey;
    return journey.active
      ? { ...journey, queue: [...journey.queue, action.route] }
      : { ...journey, active: action.route };
  }
  if (!journey.active || !validDeliveryProof(journey.active.id, action.proof) || !action.proof)
    return journey;
  return {
    active: journey.queue[0] ?? null,
    queue: journey.queue.slice(1),
    completed: [...journey.completed, journey.active],
    proofs: [...journey.proofs, action.proof],
  };
}
