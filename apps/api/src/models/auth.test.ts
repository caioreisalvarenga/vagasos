import { describe, expect, it } from "vitest";
import { passwordPolicy, registerSchema, resetPasswordCodeSchema } from "./auth.js";

describe("passwordPolicy", () => {
  it("rejects too short password", () => {
    expect(() => passwordPolicy.parse("Ab1")).toThrow();
  });
  it("rejects password with spaces", () => {
    expect(() => passwordPolicy.parse("abc 123")).toThrow();
  });
  it("accepts simple password meeting minimum", () => {
    expect(passwordPolicy.parse("123456")).toBe("123456");
  });
});

describe("registerSchema", () => {
  it("normalizes email", () => {
    const v = registerSchema.parse({ email: "TEST@Email.COM ", password: "123456" });
    expect(v.email).toBe("test@email.com");
  });
});

describe("resetPasswordCodeSchema", () => {
  it("accepts 6-digit code", () => {
    const v = resetPasswordCodeSchema.parse({ email: "A@B.COM", code: "123456", newPassword: "abcdef" });
    expect(v.code).toBe("123456");
    expect(v.email).toBe("a@b.com");
  });
});
