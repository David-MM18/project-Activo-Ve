import { describe, expect, it } from "vitest";
import { chosenDriverFare, suggestedDriverFare } from "@/lib/driver-pricing";

describe("Driver chooses the fare", () => {
  it("uses the recommendation only when no custom fare was chosen", () => {
    expect(chosenDriverFare(40, null)).toBe(suggestedDriverFare(40));
  });
  it("allows a fare above the recommendation", () => {
    expect(chosenDriverFare(40, "150")).toBe(150);
  });
  it("allows a fare below the recommendation", () => {
    expect(chosenDriverFare(40, "30")).toBe(30);
  });
  it("does not overwrite the driver's fare when space changes", () => {
    expect(chosenDriverFare(65, "150")).toBe(150);
  });
  it("rejects blank, negative and invalid amounts", () => {
    for (const value of ["", "0", "-2", "invalid"]) expect(chosenDriverFare(40, value)).toBeNull();
  });
});