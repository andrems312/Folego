import { describe, expect, it } from "vitest";
import { migrarEnvelope, VERSAO_ESTADO } from "../migracoes";

/** Estado no formato v1 (sem `onboardingConcluido`), com uma conta parcial. */
function estadoV1() {
  return {
    config: { saldoAbertura: 300_000, margemSeguranca: 100_000 },
    movimentacoes: [
      { id: "s1", tipo: "saida", valor: 100_000, valorPago: 40_000, data: "2026-03-10", categoriaId: "materiais", status: "pendente" },
      { id: "e1", tipo: "entrada", valor: 200_000, data: "2026-03-05", categoriaId: "servicos", status: "realizado" },
    ],
    reservas: [{ id: "r1", nome: "Impostos", alvo: 120_000, saldoAtual: 80_000 }],
  };
}

type EstadoMig = ReturnType<typeof estadoV1> & {
  config: { onboardingConcluido?: boolean };
  categorias?: { id: string }[];
};

describe("migrarEnvelope", () => {
  it("a versão atual do schema é 3", () => {
    expect(VERSAO_ESTADO).toBe(3);
  });

  it("versão atual passa direto, sem alterar (mesma referência)", () => {
    const v3 = { ...estadoV1(), categorias: [] };
    const r = migrarEnvelope(3, v3);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.estado).toBe(v3);
  });

  it("v2 → v3 adiciona as categorias padrão e preserva o resto", () => {
    const v2 = { ...estadoV1(), config: { ...estadoV1().config, onboardingConcluido: true } };
    const r = migrarEnvelope(2, v2);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const e = r.estado as EstadoMig;
      expect(Array.isArray(e.categorias)).toBe(true);
      expect(e.categorias?.some((c) => c.id === "materiais")).toBe(true);
      expect(e.movimentacoes).toEqual(v2.movimentacoes);
      expect(e.config.onboardingConcluido).toBe(true);
    }
  });

  it("v1 → v3 marca onboarding, adiciona categorias e preserva tudo (inclui parcial)", () => {
    const v1 = estadoV1();
    const r = migrarEnvelope(1, v1);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const e = r.estado as EstadoMig;
      expect(e.config.onboardingConcluido).toBe(true);
      expect(Array.isArray(e.categorias)).toBe(true);
      expect(e.config.saldoAbertura).toBe(300_000);
      expect(e.config.margemSeguranca).toBe(100_000);
      expect(e.movimentacoes).toEqual(v1.movimentacoes); // parcial (valorPago) intacta
      expect(e.reservas).toEqual(v1.reservas);
    }
  });

  it("não muta o estado original ao migrar v1", () => {
    const v1 = estadoV1();
    migrarEnvelope(1, v1);
    expect(
      (v1.config as { onboardingConcluido?: boolean }).onboardingConcluido,
    ).toBeUndefined();
    expect((v1 as EstadoMig).categorias).toBeUndefined();
  });

  it("idempotência: v1 migrado e depois tratado como v3 não muda de novo", () => {
    const r1 = migrarEnvelope(1, estadoV1());
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      const r2 = migrarEnvelope(3, r1.estado);
      expect(r2.ok).toBe(true);
      if (r2.ok) expect(r2.estado).toBe(r1.estado);
    }
  });

  it("v2 que já tem categorias não as duplica", () => {
    const v2 = { ...estadoV1(), categorias: [{ id: "x", nome: "X", tipo: "saida", ativa: true }] };
    const r = migrarEnvelope(2, v2);
    expect(r.ok).toBe(true);
    if (r.ok) expect((r.estado as EstadoMig).categorias).toHaveLength(1);
  });

  it("versão desconhecida => erro de migração (sem sobrescrever dados)", () => {
    expect(migrarEnvelope(999, estadoV1()).ok).toBe(false);
    expect(migrarEnvelope(undefined, estadoV1()).ok).toBe(false);
    expect(migrarEnvelope("x", estadoV1()).ok).toBe(false);
    const r = migrarEnvelope(0, estadoV1());
    if (!r.ok) expect(r.mensagem).toMatch(/[Vv]ersão/);
  });

  it("estrutura inesperada na v1 é devolvida como está (validação rejeita depois)", () => {
    const r = migrarEnvelope(1, 42);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.estado).toBe(42);
  });
});
