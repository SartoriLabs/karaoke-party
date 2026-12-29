import { describe, expect, it } from "vitest";
import { normalizeName, sanitizeNameInput, validateName } from "../validation";

describe("validateName", () => {
  it("accepts letters, accents, numbers and spaces up to 15 chars", () => {
    expect(validateName("João")).toBeNull();
    expect(validateName("Maria Conceição")).toBeNull();
    expect(validateName("DJ 2000")).toBeNull();
    expect(validateName("Ângela Ünïcode")).toBeNull();
  });

  it("rejects empty, long or symbol names", () => {
    expect(validateName("   ")).not.toBeNull();
    expect(validateName("a".repeat(16))).not.toBeNull();
    expect(validateName("Ana!")).not.toBeNull();
    expect(validateName("Ana 🎤")).not.toBeNull();
    expect(validateName("<script>")).not.toBeNull();
  });

  it("normalizes spaces", () => {
    expect(normalizeName("  Ana   Paula ")).toBe("Ana Paula");
  });

  it("strips invalid characters while typing", () => {
    expect(sanitizeNameInput("Zé!@# 🎤 Ninguém")).toBe("Zé  Ninguém");
    expect(sanitizeNameInput("a".repeat(20))).toHaveLength(15);
  });
});
