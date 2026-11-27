import { describe, expect, it } from "vitest";
import type { EstadoFinanceiro } from "@/domain";
import { interpretarMargem, previsaoLivre } from "../config";

describe("interpretarMargem", () => {
  it("vazio vira zero", () => {
    expect(interpretarMargem("")).toEqual({ ok: true, centavos: 0 });
    expect(interpretarMargem("   ")).toEqual({ ok: true, centavos: 0 });
  });

  it("converte e aceita zero explícito", () => {
    expect(interpretarMargem("1.000,00")).toEqual({ ok: true, centavos: 100_000 });
    expect(interpretarMargem("0,00")).toEqual({ ok: true, centavos: 0 });
  });

  it("rejeita inválido", () => {
    expect(interpretarMargem("abc").ok).toBe(false);
  });

  it("rejeita negativo", () => {
    const r = interpretarMargem("-1,00");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/negativa/i);
  });
});

describe("previsaoLivre", () => {
  // saldoReal = 300.000 + 200.000 = 500.000; comprometido = reserva 80.000.
  const estado: EstadoFinanceiro = {
    config: { saldoAbertura: 300_000, margemSeguranca: 100_000 },
    movimentacoes: [
      { id: "e1", tipo: "entrada", valor: 200_000, data: "2026-03-10", categoriaId: "servicos", status: "realizado" },
    ],
    reservas: [{ id: "r1", nome: "Impostos", saldoAtual: 80_000 }],
  };

  it("max(0, saldoReal − comprometido − margem)", () => {
    expect(previsaoLivre(estado, 0)).toBe(420_000); // 500k − 80k − 0
    expect(previsaoLivre(estado, 100_000)).toBe(320_000);
    expect(previsaoLivre(estado, 250_000)).toBe(170_000);
  });

  it("nunca fica negativo (piso em zero)", () => {
    expect(previsaoLivre(estado, 9_000_000)).toBe(0);
  });
});
