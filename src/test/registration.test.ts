import { describe, expect, it } from "vitest";
import { companySchema, driverSchema } from "@/lib/registration";

const site = {
  name: "Planta Valencia",
  address: "Valencia, Carabobo",
  point: { lat: 10.24, lng: -67.99 },
};
const company = {
  name: "Empresa de prueba",
  rif: "J-12345678-9",
  email: "demo@example.com",
  contact: "+584120000000",
  sites: [site],
};
const driver = {
  name: "Conductor de prueba",
  cedula: "V-12345678",
  email: "demo@example.com",
  contact: "@demo",
  license: "123456",
  vehicle: "NPR",
  plate: "ABC123",
  maxKg: 3500,
  cargo: "Repuestos",
  zone: "Valencia",
  basePoint: { lat: 10.24, lng: -67.99 },
};
describe("Company registration", () => {
  it("requires a RIF", () => {
    expect(companySchema.safeParse({ ...company, rif: "" }).success).toBe(false);
  });
  it("requires name, email and contact", () => {
    for (const field of ["name", "email", "contact"])
      expect(companySchema.safeParse({ ...company, [field]: "" }).success).toBe(false);
  });
  it("accepts several plant locations", () => {
    expect(
      companySchema.safeParse({ ...company, sites: [site, { ...site, name: "Planta Caracas" }] })
        .success,
    ).toBe(true);
  });
  it("requires a map point for every location", () => {
    expect(
      companySchema.safeParse({ ...company, sites: [site, { ...site, point: null }] }).success,
    ).toBe(false);
  });
  it("requires a written address", () => {
    expect(companySchema.safeParse({ ...company, sites: [{ ...site, address: "" }] }).success).toBe(
      false,
    );
  });
});
describe("Driver registration", () => {
  it("requires a name and identity document", () => {
    expect(driverSchema.safeParse({ ...driver, cedula: "" }).success).toBe(false);
    expect(driverSchema.safeParse({ ...driver, name: "" }).success).toBe(false);
  });
  it("requires email and contact", () => {
    expect(driverSchema.safeParse({ ...driver, email: "" }).success).toBe(false);
    expect(driverSchema.safeParse({ ...driver, contact: "" }).success).toBe(false);
  });
  it("requires a license", () => {
    expect(driverSchema.safeParse({ ...driver, license: "" }).success).toBe(false);
  });
  it("requires vehicle and cargo specifications", () => {
    expect(driverSchema.safeParse({ ...driver, vehicle: "" }).success).toBe(false);
    expect(driverSchema.safeParse({ ...driver, cargo: "" }).success).toBe(false);
  });
  it("accepts a positive cargo limit and rejects zero", () => {
    expect(driverSchema.safeParse(driver).success).toBe(true);
    expect(driverSchema.safeParse({ ...driver, maxKg: 0 }).success).toBe(false);
  });
});
