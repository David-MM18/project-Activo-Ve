import { describe, expect, it } from "vitest";
import { deliveryQr, validDeliveryProof } from "@/lib/delivery-proof";
import { initialJourney, journeyReducer } from "@/lib/driver-routes";
const proof = {
  routeId: "R-118",
  evidenceName: "nota.pdf",
  qr: deliveryQr("R-118"),
  receiver: "María Pérez",
  consent: true,
  signerRole: "comprador" as const,
};
describe("Delivery confirmation requirements", () => {
  it("only accepts the buyer's receipt, not a driver's signature", () => {
    expect(validDeliveryProof("R-118", { ...proof, signerRole: "conductor" })).toBe(false);
  });
  it("requires a photo or delivery note", () => {
    expect(validDeliveryProof("R-118", { ...proof, evidenceName: "" })).toBe(false);
  });
  it("requires scanning the QR of this delivery", () => {
    expect(validDeliveryProof("R-118", { ...proof, qr: "" })).toBe(false);
    expect(validDeliveryProof("R-118", { ...proof, qr: deliveryQr("R-124") })).toBe(false);
  });
  it("requires the receiver name and signature consent", () => {
    expect(validDeliveryProof("R-118", { ...proof, receiver: "" })).toBe(false);
    expect(validDeliveryProof("R-118", { ...proof, consent: false })).toBe(false);
  });
  it("does not finish the active delivery without evidence and signature", () => {
    const initial = initialJourney();
    expect(journeyReducer(initial, { type: "complete" })).toEqual(initial);
  });
  it("records the receipt when all requirements are present", () => {
    expect(validDeliveryProof("R-118", proof)).toBe(true);
    expect(journeyReducer(initialJourney(), { type: "complete", proof }).proofs).toEqual([proof]);
  });
});
