import { describe, expect, it } from "vitest";
import { paymentMethods, validatePaymentReference } from "@/lib/payment";

describe("Payment methods", () => {
  it("offers bank transfer", () => { expect(paymentMethods.some((method) => method.id === "transferencia")).toBe(true); });
  it("offers Zelle", () => { expect(paymentMethods.some((method) => method.id === "zelle")).toBe(true); });
  it("offers PayPal", () => { expect(paymentMethods.some((method) => method.id === "paypal")).toBe(true); });
  it("offers Binance without P2P", () => { expect(paymentMethods.some((method) => method.id === "binance")).toBe(true); expect(paymentMethods.some((method) => String(method.id) === "p2p")).toBe(false); });
  it("keeps amounts in USD or Bs", () => { expect(paymentMethods.every((method) => ["USD", "Bs"].includes(method.currency))).toBe(true); });
  it("rejects an empty payment reference", () => { expect(validatePaymentReference("  ")).toBe(false); expect(validatePaymentReference("OP-2041")).toBe(true); });
});