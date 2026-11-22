import { describe, expect, it } from "vitest";
import { availableLoad } from "@/lib/driver-load";

describe("Available vehicle payload", () => {
  it("subtracts the carried weight from the vehicle maximum", () => {
    expect(availableLoad(3500, 2100)).toEqual({ kg: 1400, percent: 40 });
  });
  it("calculates the percentage relative to the vehicle maximum", () => {
    expect(availableLoad(5000, 2500)).toEqual({ kg: 2500, percent: 50 });
  });
  it("reports full availability for an empty vehicle", () => {
    expect(availableLoad(3500, 0)).toEqual({ kg: 3500, percent: 100 });
  });
  it("reports zero availability at the maximum load", () => {
    expect(availableLoad(3500, 3500)).toEqual({ kg: 0, percent: 0 });
  });
  it("rejects overloaded or invalid vehicle weights", () => {
    for (const [max, loaded] of [[3500, 3501], [0, 0], [3500, -1], [NaN, 0], [3500, Infinity]]) {
      if (max === undefined || loaded === undefined) throw new Error("Missing test values");
      expect(availableLoad(max, loaded)).toBeNull();
    }
  });
});