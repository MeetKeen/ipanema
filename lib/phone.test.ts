import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each(["+7 900 123-45-67", "8 (900) 123-45-67", "79001234567", "9001234567", "+8 900 123-45-67", "+7\u2011900\u2013123-45-67"])(
    "normalizes %s",
    (input) => expect(normalizePhone(input)).toBe("+79001234567"),
  );

  it("keeps foreign numbers", () => {
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
  });

  it.each(["", "12345", "+7900123456", "8900abc4567"])("rejects %j", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});
