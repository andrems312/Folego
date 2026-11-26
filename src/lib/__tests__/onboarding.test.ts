import { describe, expect, it } from "vitest";
import { interpretarValoresOnboarding } from "../onboarding";

describe("interpretarValoresOnboarding", () => {
  it("campos vazios viram zero (saldo e margem podem ser zero)", () => {
    const r = interpretarValoresOnboarding("", "");
    expect(r).toEqual({ ok: true, saldoAbertura: 0, margemSeguranca: 0 });
  });

  it("converte saldo e margem digitados para centavos", () => {
    const r = interpretarValoresOnboarding("2.000,00", "500,00");
    expect(r).toEqual({ ok: true, saldoAbertura: 200_000, margemSeguranca: 50_000 });
  });

  it("saldo preenchido e margem vazia (margem = 0)", () => {
    const r = interpretarValoresOnboarding("1.500,00", "   ");
    expect(r).toEqual({ ok: true, saldoAbertura: 150_000, margemSeguranca: 0 });
  });

  it("aceita zero explícito", () => {
    const r = interpretarValoresOnboarding("0,00", "0");
    expect(r).toEqual({ ok: true, saldoAbertura: 0, margemSeguranca: 0 });
  });

  it("rejeita saldo inválido", () => {
    const r = interpretarValoresOnboarding("abc", "");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.campo).toBe("saldo");
  });

  it("rejeita saldo negativo", () => {
    const r = interpretarValoresOnboarding("-10,00", "");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.campo).toBe("saldo");
      expect(r.erro).toMatch(/negativo/i);
    }
  });

  it("rejeita margem inválida (saldo válido) apontando o campo margem", () => {
    const r = interpretarValoresOnboarding("1.000,00", "xyz");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.campo).toBe("margem");
  });

  it("rejeita margem negativa", () => {
    const r = interpretarValoresOnboarding("1.000,00", "-1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.campo).toBe("margem");
  });
});
