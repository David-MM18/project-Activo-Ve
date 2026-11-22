import { describe, expect, it } from "vitest";
import {
  acceptanceBlock,
  initialJourney,
  journeyReducer,
  type DriverRoute,
} from "@/lib/driver-routes";
import { deliveryQr } from "@/lib/delivery-proof";
const proof = {
  routeId: "R-118",
  evidenceName: "entrega.jpg",
  qr: deliveryQr("R-118"),
  receiver: "María",
  consent: true,
  signerRole: "comprador" as const,
};

const onward: DriverRoute = {
  id: "R-124",
  driver: "Carlos Mendoza",
  from: "Valencia",
  to: "Caracas",
  space: 25,
  departs: "Mañana 06:00",
  rate: "45% tarifa",
  status: "Disponible",
};
const unrelated: DriverRoute = { ...onward, id: "R-121", from: "Puerto Cabello", to: "Valencia" };

describe("Consecutive driver deliveries", () => {
  it("keeps only R-118 active when accepting R-124 from its Valencia destination", () => {
    const state = journeyReducer(initialJourney(), { type: "accept", route: onward });
    expect(state.active?.id).toBe("R-118");
    expect(state.queue.map((route) => route.id)).toEqual(["R-124"]);
  });
  it("rejects a Puerto Cabello pickup while the current destination is Valencia", () => {
    expect(acceptanceBlock(initialJourney(), unrelated)).toBe("Origen requerido: Valencia");
    expect(journeyReducer(initialJourney(), { type: "accept", route: unrelated })).toEqual(
      initialJourney(),
    );
  });
  it("does not activate a queued route until the current delivery is completed", () => {
    const queued = journeyReducer(initialJourney(), { type: "accept", route: onward });
    const next = journeyReducer(queued, { type: "complete", proof });
    expect(next.active?.id).toBe("R-124");
    expect(next.queue).toEqual([]);
    expect(next.completed.map((route) => route.id)).toEqual(["R-118"]);
  });
  it("chains later pickups from the last queued destination", () => {
    const queued = journeyReducer(initialJourney(), { type: "accept", route: onward });
    const next = { ...onward, id: "R-130", from: "Caracas", to: "Puerto Cabello" };
    expect(
      journeyReducer(queued, { type: "accept", route: next }).queue.map((route) => route.id),
    ).toEqual(["R-124", "R-130"]);
    expect(
      journeyReducer(queued, { type: "accept", route: { ...next, from: "Valencia" } }),
    ).toEqual(queued);
  });
  it("does not accept the same route twice", () => {
    const state = journeyReducer(initialJourney(), { type: "accept", route: onward });
    expect(journeyReducer(state, { type: "accept", route: onward })).toEqual(state);
  });
  it("allows a new active route after all deliveries have ended", () => {
    const done = journeyReducer(initialJourney(), { type: "complete", proof });
    expect(done.active).toBeNull();
    expect(journeyReducer(done, { type: "accept", route: unrelated }).active?.id).toBe("R-121");
    const original = initialJourney().active;
    if (!original) throw new Error("Expected initial active route");
    expect(journeyReducer(done, { type: "accept", route: original })).toEqual(done);
  });
});
