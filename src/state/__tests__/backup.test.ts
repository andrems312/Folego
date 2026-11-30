import { describe, expect, it } from "vitest";
import { CATEGORIAS_INICIAIS } from "@/domain";
import type { EstadoFinanceiro } from "@/domain";
import {
  APP_ID,
  lerBackup,
  montarBackup,
  serializarBackup,
  TIPO_BACKUP,
  VERSAO_BACKUP,
} from "../backup";
import { VERSAO_ESTADO } from "../migracoes";

const TS = "2026-03-10T12:00:00.000Z";

function estadoV3Valido(): EstadoFinanceiro {
  return {
    config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
    movimentacoes: [
      {
        id: "m1",
        tipo: "saida",
        valor: 5_000,
        data: "2026-03-10",
        categoriaId: "materiais",
        status: "pendente",
      },
    ],
    reservas: [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
    categorias: [...CATEGORIAS_INICIAIS],
  };
}

// Monta o TEXTO de um arquivo de backup, permitindo sobrescrever campos p/ os erros.
function textoBackup(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    app: APP_ID,
    tipo: TIPO_BACKUP,
    versaoBackup: VERSAO_BACKUP,
    exportadoEm: TS,
    schema: VERSAO_ESTADO,
    estado: estadoV3Valido(),
    ...over,
  });
}

describe("montarBackup / serializarBackup", () => {
  it("monta a estrutura e os metadados corretos", () => {
    const b = montarBackup(estadoV3Valido(), TS);
    expect(b).toMatchObject({
      app: "folego",
      tipo: "backup",
      versaoBackup: 1,
      schema: VERSAO_ESTADO,
      exportadoEm: TS,
    });
    expect(b.estado.movimentacoes).toHaveLength(1);
    expect(b.estado.categorias).toHaveLength(6);
  });

  it("é determinística: usa o timestamp fornecido, sem ler o relógio", () => {
    const t = "2026-01-02T03:04:05.000Z";
    expect(montarBackup(estadoV3Valido(), t).exportadoEm).toBe(t);
    // Duas montagens com o mesmo timestamp são idênticas.
    expect(montarBackup(estadoV3Valido(), t)).toEqual(
      montarBackup(estadoV3Valido(), t),
    );
  });

  it("rejeita timestamp inválido", () => {
    expect(() => montarBackup(estadoV3Valido(), "ontem")).toThrow();
    expect(() => montarBackup(estadoV3Valido(), "2026-13-40T99:99")).toThrow();
    expect(() => montarBackup(estadoV3Valido(), "")).toThrow();
    expect(() => montarBackup(estadoV3Valido(), "2026-03-10")).toThrow(); // sem hora
  });

  it("não modifica o estado de origem (cópia defensiva)", () => {
    const e = estadoV3Valido();
    const snapshot = JSON.stringify(e);
    const b = montarBackup(e, TS);
    b.estado.movimentacoes.push({
      id: "x",
      tipo: "entrada",
      valor: 1,
      data: "2026-03-11",
      categoriaId: "servicos",
      status: "realizado",
    });
    expect(JSON.stringify(e)).toBe(snapshot); // origem intacta
  });

  it("serializa JSON legível e faz round-trip de leitura", () => {
    const json = serializarBackup(estadoV3Valido(), TS);
    expect(json).toContain("\n"); // indentado (legível)
    expect(JSON.parse(json)).toEqual(montarBackup(estadoV3Valido(), TS));

    const r = lerBackup(json);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.schemaOriginal).toBe(VERSAO_ESTADO);
      expect(r.exportadoEm).toBe(TS); // round-trip preserva a data
      expect(r.estado.movimentacoes).toHaveLength(1);
    }
  });
});

describe("lerBackup — sucesso e migração", () => {
  it("aceita um backup válido no schema atual (v3)", () => {
    const r = lerBackup(textoBackup());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.schemaOriginal).toBe(3);
      expect(r.exportadoEm).toBe(TS); // devolvido tal como no envelope
      expect(r.estado.categorias).toHaveLength(6);
      expect(r.estado.movimentacoes[0]?.categoriaId).toBe("materiais");
    }
  });

  it("migra um backup de schema v1 para v3 (onboarding + categorias)", () => {
    const estadoV1 = {
      config: { saldoAbertura: 100_000, margemSeguranca: 0 }, // sem onboardingConcluido
      movimentacoes: [
        { id: "m1", tipo: "saida", valor: 5_000, data: "2026-03-10", categoriaId: "materiais", status: "pendente" },
      ],
      reservas: [],
      // sem categorias
    };
    const r = lerBackup(textoBackup({ schema: 1, estado: estadoV1 }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.schemaOriginal).toBe(1);
      expect(r.estado.config.onboardingConcluido).toBe(true); // v1→v2
      expect(r.estado.categorias).toHaveLength(6); // v2→v3
      expect(r.estado.categorias?.map((c) => c.id)).toContain("materiais");
    }
  });

  it("migra um backup de schema v2 para v3 (adiciona categorias)", () => {
    const estadoV2 = {
      config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
      movimentacoes: [],
      reservas: [],
      // sem categorias
    };
    const r = lerBackup(textoBackup({ schema: 2, estado: estadoV2 }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.schemaOriginal).toBe(2);
      expect(r.estado.categorias).toHaveLength(6);
    }
  });
});

describe("lerBackup — erros discriminados", () => {
  it("JSON inválido", () => {
    const r = lerBackup("{ nao é json");
    expect(r).toMatchObject({ ok: false, codigo: "JSON_INVALIDO" });
  });

  it("arquivo vazio", () => {
    const r = lerBackup("");
    expect(r).toMatchObject({ ok: false, codigo: "JSON_INVALIDO" });
  });

  it("não é objeto (ex.: array ou número)", () => {
    expect(lerBackup("[]")).toMatchObject({ ok: false, codigo: "FORMATO_INVALIDO" });
    expect(lerBackup("42")).toMatchObject({ ok: false, codigo: "FORMATO_INVALIDO" });
  });

  it("identificador app inválido", () => {
    const r = lerBackup(textoBackup({ app: "outro-app" }));
    expect(r).toMatchObject({ ok: false, codigo: "FORMATO_INVALIDO" });
  });

  it("tipo ausente ou incorreto", () => {
    expect(lerBackup(textoBackup({ tipo: undefined }))).toMatchObject({
      ok: false,
      codigo: "FORMATO_INVALIDO",
    });
    expect(lerBackup(textoBackup({ tipo: "exportacao" }))).toMatchObject({
      ok: false,
      codigo: "FORMATO_INVALIDO",
    });
  });

  it("timestamp ausente ou inválido", () => {
    expect(lerBackup(textoBackup({ exportadoEm: undefined }))).toMatchObject({
      ok: false,
      codigo: "FORMATO_INVALIDO",
    });
    expect(lerBackup(textoBackup({ exportadoEm: "ontem" }))).toMatchObject({
      ok: false,
      codigo: "FORMATO_INVALIDO",
    });
  });

  it("versaoBackup ausente, inválida ou não suportada", () => {
    expect(lerBackup(textoBackup({ versaoBackup: undefined }))).toMatchObject({
      ok: false,
      codigo: "VERSAO_BACKUP_NAO_SUPORTADA",
    });
    expect(lerBackup(textoBackup({ versaoBackup: 2 }))).toMatchObject({
      ok: false,
      codigo: "VERSAO_BACKUP_NAO_SUPORTADA",
    });
  });

  it("schema ausente, inválido ou futuro é rejeitado sem downgrade", () => {
    expect(lerBackup(textoBackup({ schema: undefined }))).toMatchObject({
      ok: false,
      codigo: "SCHEMA_NAO_SUPORTADO",
    });
    expect(lerBackup(textoBackup({ schema: 0 }))).toMatchObject({
      ok: false,
      codigo: "SCHEMA_NAO_SUPORTADO",
    });
    expect(lerBackup(textoBackup({ schema: 2.5 }))).toMatchObject({
      ok: false,
      codigo: "SCHEMA_NAO_SUPORTADO",
    });
    expect(lerBackup(textoBackup({ schema: VERSAO_ESTADO + 1 }))).toMatchObject({
      ok: false,
      codigo: "SCHEMA_NAO_SUPORTADO",
    });
  });

  it("estado malformado falha na validação de domínio (ESTADO_INVALIDO)", () => {
    const estadoMalformado = {
      config: { saldoAbertura: 0, margemSeguranca: 0 },
      movimentacoes: [
        { id: "m1", tipo: "saida", valor: -5, data: "2026-03-10", categoriaId: "x", status: "pendente" },
      ],
      reservas: [],
    };
    const r = lerBackup(textoBackup({ schema: 3, estado: estadoMalformado }));
    expect(r).toMatchObject({ ok: false, codigo: "ESTADO_INVALIDO" });
  });

  it("ids de movimentação duplicados são rejeitados (ESTADO_INVALIDO)", () => {
    const comDuplicado = {
      config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
      movimentacoes: [
        { id: "dup", tipo: "saida", valor: 1_000, data: "2026-03-10", categoriaId: "materiais", status: "pendente" },
        { id: "dup", tipo: "saida", valor: 2_000, data: "2026-03-11", categoriaId: "materiais", status: "pendente" },
      ],
      reservas: [],
      categorias: [...CATEGORIAS_INICIAIS],
    };
    const r = lerBackup(textoBackup({ estado: comDuplicado }));
    expect(r).toMatchObject({ ok: false, codigo: "ESTADO_INVALIDO" });
  });

  it("vínculo de reserva inexistente é rejeitado (ESTADO_INVALIDO)", () => {
    const vinculoInvalido = {
      config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
      movimentacoes: [
        { id: "m1", tipo: "saida", valor: 1_000, data: "2026-03-10", categoriaId: "materiais", status: "pendente", reservaId: "nao-existe" },
      ],
      reservas: [],
      categorias: [...CATEGORIAS_INICIAIS],
    };
    const r = lerBackup(textoBackup({ estado: vinculoInvalido }));
    expect(r).toMatchObject({ ok: false, codigo: "ESTADO_INVALIDO" });
  });
});
