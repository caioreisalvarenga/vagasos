import { describe, expect, it } from "vitest";
import { detectCvLang, pickPreferredResume, scoreCvAgainstJob, normalizeTokens } from "./atsScoring.js";

describe("atsScoring", () => {
  it("detects english job text", () => {
    expect(detectCvLang("We are looking for a React developer with experience")).toBe("en");
  });

  it("detects portuguese job text", () => {
    expect(detectCvLang("Vaga para desenvolvedor com experiência em empresa remota")).toBe("pt");
  });

  it("picks preferred resume by language", () => {
    const picked = pickPreferredResume("React developer remote", "curriculo pt", "english resume");
    expect(picked?.lang).toBe("en");
    expect(picked?.text).toBe("english resume");
  });

  it("scores overlap", () => {
    const cv = new Set(normalizeTokens("react typescript node docker"));
    const score = scoreCvAgainstJob("React developer typescript docker remoto", cv);
    expect(score).toBeGreaterThan(0);
  });
});
