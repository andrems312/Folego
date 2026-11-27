import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_INICIAIS,
  categoriasAtivasDoTipo,
  criarCategoria,
  desativarCategoria,
  editarCategoria,
  reativarCategoria,
  resolverNomeCategoria,
} from "@/domain";
import type { EstadoFinanceiro } from "@/domain";

function base(): EstadoFinanceiro {
  return {
    config: { saldoAbertura: 0, margemSeguranca: 0 },
    movimentacoes: [],
    reservas: [],
    categorias: [...CATEGORIAS_INICIAIS],
  };
}

describe("CATEGORIAS_INICIAIS", () => {
  it("traz os padrões com tipo e ativas", () => {
    expect(CATEGORIAS_INICIAIS).toHaveLength(6);
    expect(CATEGORIAS_INICIAIS.every((c) => c.ativa)).toBe(true);
    expect(CATEGORIAS_INICIAIS.find((c) => c.id === "servicos")?.tipo).toBe("entrada");
    expect(CATEGORIAS_INICIAIS.find((c) => c.id === "materiais")?.tipo).toBe("saida");
    expect(CATEGORIAS_INICIAIS.find((c) => c.id === "retirada")?.tipo).toBe("retirada");
  });
});

describe("criarCategoria", () => {
  it("cria uma categoria ativa, preservando as existentes", () => {
    const e = base();
    const r = criarCategoria(e, { id: "c-mao", nome: "  Mão de obra  ", tipo: "saida" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.categorias).toHaveLength(7);
      expect(r.estado.categorias?.at(-1)).toEqual({
        id: "c-mao",
        nome: "Mão de obra",
        tipo: "saida",
        ativa: true,
      });
    }
    expect(e.categorias).toHaveLength(6); // original intacto
  });

  it("rejeita nome vazio", () => {
    const r = criarCategoria(base(), { id: "x", nome: "   ", tipo: "saida" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("NOME_INVALIDO");
  });

  it("rejeita tipo inválido", () => {
    const r = criarCategoria(base(), {
      id: "x",
      nome: "X",
      tipo: "qualquer" as "saida",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("CATEGORIA_INVALIDA");
  });

  it("rejeita id duplicado", () => {
    const r = criarCategoria(base(), { id: "materiais", nome: "Outra", tipo: "saida" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("CATEGORIA_DUPLICADA");
  });
});

describe("editarCategoria", () => {
  it("renomeia preservando tipo, id e ativa", () => {
    const r = editarCategoria(base(), "materiais", { nome: "Insumos" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      const c = r.estado.categorias?.find((x) => x.id === "materiais");
      expect(c).toEqual({ id: "materiais", nome: "Insumos", tipo: "saida", ativa: true });
    }
  });

  it("rejeita categoria inexistente", () => {
    const r = editarCategoria(base(), "nao-existe", { nome: "X" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("CATEGORIA_INEXISTENTE");
  });

  it("rejeita nome vazio", () => {
    const r = editarCategoria(base(), "materiais", { nome: "  " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("NOME_INVALIDO");
  });
});

describe("desativar / reativar (soft-delete preserva histórico)", () => {
  it("desativar marca ativa=false sem remover", () => {
    const r = desativarCategoria(base(), "ferramentas");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.estado.categorias).toHaveLength(6); // não removida
      expect(r.estado.categorias?.find((c) => c.id === "ferramentas")?.ativa).toBe(false);
    }
  });

  it("reativar volta ativa=true", () => {
    const desativado = desativarCategoria(base(), "ferramentas");
    if (desativado.ok) {
      const r = reativarCategoria(desativado.estado, "ferramentas");
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.estado.categorias?.find((c) => c.id === "ferramentas")?.ativa).toBe(true);
      }
    }
  });

  it("desativar/reativar categoria inexistente é rejeitado", () => {
    expect(desativarCategoria(base(), "x").ok).toBe(false);
    expect(reativarCategoria(base(), "x").ok).toBe(false);
  });
});

describe("resolverNomeCategoria", () => {
  it("resolve pelo estado, inclusive categorias inativas (histórico legível)", () => {
    const desativado = desativarCategoria(base(), "materiais");
    if (desativado.ok) {
      expect(resolverNomeCategoria(desativado.estado.categorias, "materiais")).toBe(
        "Materiais",
      );
    }
  });

  it("id desconhecido ou nulo vira 'Outros'", () => {
    expect(resolverNomeCategoria(base().categorias, "inexistente")).toBe("Outros");
    expect(resolverNomeCategoria(base().categorias, null)).toBe("Outros");
  });

  it("sem categorias no estado, cai nos padrões", () => {
    expect(resolverNomeCategoria(undefined, "impostos")).toBe("Impostos");
    expect(resolverNomeCategoria([], "servicos")).toBe("Serviços prestados");
  });
});

describe("categoriasAtivasDoTipo", () => {
  it("filtra por tipo e só ativas", () => {
    const desativado = desativarCategoria(base(), "ferramentas");
    const cats = desativado.ok ? desativado.estado.categorias : base().categorias;
    const saidas = categoriasAtivasDoTipo(cats, "saida");
    expect(saidas.map((c) => c.id)).toEqual(["materiais", "deslocamento", "impostos"]);
    expect(categoriasAtivasDoTipo(cats, "entrada").map((c) => c.id)).toEqual(["servicos"]);
    expect(categoriasAtivasDoTipo(cats, "retirada").map((c) => c.id)).toEqual(["retirada"]);
  });
});
