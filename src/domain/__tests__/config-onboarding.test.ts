import { describe, expect, it } from "vitest";
import {
  concluirOnboarding,
  definirMargemSeguranca,
  definirSaldoAbertura,
  projetarCaixa,
  resumoFinanceiro,
  saldoReal,
} from "@/domain";
import type { EstadoFinanceiro } from "@/domain";

/**
 * Entrega 2.9 / Etapa A — operações de config + onboarding (puras, imutáveis).
 * base: saldoReal = 300.000 + 200.000 − 50.000 = 450.000; reserva 80.000.
 */
function base(): EstadoFinanceiro {
  return {
    config: { saldoAbertura: 300_000, margemSeguranca: 100_000 },
    movimentacoes: [
      { id: "e1", tipo: "entrada", valor: 200_000, data: "2026-03-10", categoriaId: "servicos", status: "realizado" },
      { id: "s1", tipo: "saida", valor: 50_000, data: "2026-03-05", categoriaId: "materiais", status: "realizado" },
    ],
    reservas: [{ id: "r1", nome: "Impostos", alvo: 120_000, saldoAtual: 80_000 }],
  };
}

describe("definirSaldoAbertura", () => {
  it("aceita zero e recalcula o saldoReal", () => {
    const r = definirSaldoAbertura(base(), 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.config.saldoAbertura).toBe(0);
      expect(saldoReal(r.estado)).toBe(150_000); // 0 + 200.000 − 50.000
    }
  });

  it("aceita valor positivo", () => {
    const r = definirSaldoAbertura(base(), 500_000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.config.saldoAbertura).toBe(500_000);
      expect(saldoReal(r.estado)).toBe(650_000);
    }
  });

  it("rejeita valor negativo (atômico, nada muda)", () => {
    const e = base();
    const r = definirSaldoAbertura(e, -100);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("VALOR_INVALIDO");
    expect(e.config.saldoAbertura).toBe(300_000); // original intacto
  });

  it("rejeita valor não inteiro ou inválido", () => {
    expect(definirSaldoAbertura(base(), 10.5).ok).toBe(false);
    expect(definirSaldoAbertura(base(), Number.NaN).ok).toBe(false);
    expect(definirSaldoAbertura(base(), Number.POSITIVE_INFINITY).ok).toBe(false);
  });

  it("preserva movimentações e reservas e não muta o original", () => {
    const e = base();
    const r = definirSaldoAbertura(e, 1_000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.movimentacoes).toEqual(e.movimentacoes);
      expect(r.estado.reservas).toEqual(e.reservas);
      expect(r.estado).not.toBe(e);
      expect(r.estado.config).not.toBe(e.config);
    }
    expect(e.config.saldoAbertura).toBe(300_000);
  });
});

describe("definirMargemSeguranca", () => {
  it("aceita zero e recalcula o livre", () => {
    const r = definirMargemSeguranca(base(), 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.config.margemSeguranca).toBe(0);
      // livreBruto = 450.000 − comprometido(80.000) − 0 = 370.000
      expect(resumoFinanceiro(r.estado).livreParaUsar).toBe(370_000);
    }
  });

  it("aceita valor positivo", () => {
    const r = definirMargemSeguranca(base(), 200_000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(resumoFinanceiro(r.estado).livreParaUsar).toBe(170_000); // 450k−80k−200k
    }
  });

  it("rejeita negativo e inválido (nada muda)", () => {
    const e = base();
    expect(definirMargemSeguranca(e, -1).ok).toBe(false);
    expect(definirMargemSeguranca(e, 3.14).ok).toBe(false);
    expect(definirMargemSeguranca(e, Number.NaN).ok).toBe(false);
    expect(e.config.margemSeguranca).toBe(100_000);
  });

  it("preserva movimentações e reservas e não muta o original", () => {
    const e = base();
    const r = definirMargemSeguranca(e, 50_000);
    if (r.ok) {
      expect(r.estado.movimentacoes).toEqual(e.movimentacoes);
      expect(r.estado.reservas).toEqual(e.reservas);
    }
    expect(e.config.margemSeguranca).toBe(100_000);
  });
});

describe("concluirOnboarding", () => {
  it("conclui com saldo e margem positivos", () => {
    const r = concluirOnboarding(base(), { saldoAbertura: 500_000, margemSeguranca: 150_000 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.config).toMatchObject({
        saldoAbertura: 500_000,
        margemSeguranca: 150_000,
        onboardingConcluido: true,
      });
      expect(saldoReal(r.estado)).toBe(650_000);
    }
  });

  it("conclui com saldo e margem zerados", () => {
    const r = concluirOnboarding(base(), { saldoAbertura: 0, margemSeguranca: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.config).toMatchObject({
        saldoAbertura: 0,
        margemSeguranca: 0,
        onboardingConcluido: true,
      });
      expect(saldoReal(r.estado)).toBe(150_000);
    }
  });

  it("rejeita valores inválidos sem alterar nada (atomicidade)", () => {
    const e = base();
    const rSaldo = concluirOnboarding(e, { saldoAbertura: -1, margemSeguranca: 100 });
    expect(rSaldo.ok).toBe(false);
    // Margem inválida também barra, e o saldo válido NÃO é aplicado.
    const rMargem = concluirOnboarding(e, { saldoAbertura: 999_999, margemSeguranca: -5 });
    expect(rMargem.ok).toBe(false);
    // Original totalmente intacto, inclusive sem marcar onboarding.
    expect(e.config.saldoAbertura).toBe(300_000);
    expect(e.config.margemSeguranca).toBe(100_000);
    expect(e.config.onboardingConcluido).toBeUndefined();
  });

  it("preserva movimentações e reservas e é imutável", () => {
    const e = base();
    const r = concluirOnboarding(e, { saldoAbertura: 10_000, margemSeguranca: 0 });
    if (r.ok) {
      expect(r.estado.movimentacoes).toEqual(e.movimentacoes);
      expect(r.estado.reservas).toEqual(e.reservas);
      expect(r.estado).not.toBe(e);
    }
    expect(e.config.onboardingConcluido).toBeUndefined();
  });
});

describe("não alteram cálculos além do esperado pela config", () => {
  it("definir o mesmo saldo não muda saldoReal nem movimentações", () => {
    const e = base();
    const r = definirSaldoAbertura(e, 300_000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(saldoReal(r.estado)).toBe(saldoReal(e));
      expect(r.estado.movimentacoes).toEqual(e.movimentacoes);
    }
  });

  it("projetarCaixa reflete o novo saldo de abertura no dia 0 e preserva a série", () => {
    const e = base();
    const antes = projetarCaixa(e, { horizonteDias: 7, hoje: "2026-03-15" });
    const r = definirSaldoAbertura(e, 400_000); // +100.000 vs 300.000
    expect(r.ok).toBe(true);
    if (r.ok) {
      const depois = projetarCaixa(r.estado, { horizonteDias: 7, hoje: "2026-03-15" });
      // Sem pendências, o confirmado de hoje é o saldoReal.
      expect(depois.dias[0]?.saldoConfirmado).toBe(saldoReal(r.estado));
      // Deslocamento uniforme de +100.000 em cada dia confirmado.
      for (let i = 0; i < depois.dias.length; i++) {
        expect((depois.dias[i]?.saldoConfirmado ?? 0) - (antes.dias[i]?.saldoConfirmado ?? 0)).toBe(
          100_000,
        );
      }
    }
  });

  it("margem não altera o saldoReal (só o livre)", () => {
    const e = base();
    const r = definirMargemSeguranca(e, 0);
    if (r.ok) expect(saldoReal(r.estado)).toBe(saldoReal(e));
  });
});
