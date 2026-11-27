import { describe, expect, it } from "vitest";
import {
  carregarEstadoFinanceiro,
  projetarCaixa,
  resumoFinanceiro,
  saldoReal,
} from "@/domain";
import { ESTADO_INICIAL_VAZIO } from "../estado-inicial";

describe("ESTADO_INICIAL_VAZIO — usuário novo (sem demo)", () => {
  it("é um estado vazio com onboarding pendente e categorias padrão", () => {
    expect(ESTADO_INICIAL_VAZIO.config.saldoAbertura).toBe(0);
    expect(ESTADO_INICIAL_VAZIO.config.margemSeguranca).toBe(0);
    expect(ESTADO_INICIAL_VAZIO.config.onboardingConcluido).toBe(false);
    expect(ESTADO_INICIAL_VAZIO.movimentacoes).toEqual([]);
    expect(ESTADO_INICIAL_VAZIO.reservas).toEqual([]);
    // Usuário novo já começa com as categorias padrão (gerenciáveis na Config/F).
    expect(ESTADO_INICIAL_VAZIO.categorias?.length).toBe(6);
  });

  it("é válido perante a porta de validação do domínio", () => {
    const e = carregarEstadoFinanceiro(ESTADO_INICIAL_VAZIO);
    expect(e.config.onboardingConcluido).toBe(false);
  });

  it("não gera inconsistências nos cálculos financeiros (tudo zero)", () => {
    expect(saldoReal(ESTADO_INICIAL_VAZIO)).toBe(0);
    const resumo = resumoFinanceiro(ESTADO_INICIAL_VAZIO);
    expect(resumo.saldoReal).toBe(0);
    expect(resumo.livreParaUsar).toBe(0);
    expect(resumo.entradasPrevistas).toBe(0);
    expect(resumo.comprometido).toBe(0);
    expect(resumo.emDeficit).toBe(false);
  });

  it("a projeção do Pulso parte de zero e não acusa risco", () => {
    const p = projetarCaixa(ESTADO_INICIAL_VAZIO, { horizonteDias: 7, hoje: "2026-03-15" });
    expect(p.dias[0]?.saldoConfirmado).toBe(0);
    expect(p.primeiroDiaDeRisco).toBeNull();
  });
});
