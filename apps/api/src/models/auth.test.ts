import { describe, expect, it } from "vitest";
import { passwordPolicy, registerSchema } from "./auth.js";

describe("passwordPolicy", () => {
  it("rejects short password", () => {
    expect(() => passwordPolicy.parse("Ab1")).toThrow();
  });
  it("rejects password without number", () => {
    expect(() => passwordPolicy.parse("abcdefgh")).toThrow();
  });
  it("accepts valid password", () => {
    expect(passwordPolicy.parse("Abcdef12")).toBe("Abcdef12");
  });
});

describe("registerSchema", () => {
  it("normalizes email", () => {
    const v = registerSchema.parse({ email: "TEST@Email.COM ", password: "Abcdef12" });
    expect(v.email).toBe("test@email.com");
  });
});
