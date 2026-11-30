import { describe, expect, it } from "vitest";
import { mensagemCategoria } from "../mensagem-categoria";

describe("mensagemCategoria — mapeador próprio de erros de categoria", () => {
  it("cobre os códigos das operações de categoria", () => {
    expect(mensagemCategoria("NOME_INVALIDO")).toMatch(/nome/i);
    expect(mensagemCategoria("CATEGORIA_NOME_DUPLICADO")).toMatch(/já existe/i);
    expect(mensagemCategoria("CATEGORIA_DUPLICADA")).toMatch(/identificador/i);
    expect(mensagemCategoria("CATEGORIA_INEXISTENTE")).toMatch(/não existe/i);
    expect(mensagemCategoria("CATEGORIA_INVALIDA")).toMatch(/tipo/i);
    expect(mensagemCategoria("ESTADO_NAO_PRONTO")).toMatch(/carregando/i);
  });

  it("código desconhecido cai numa mensagem genérica de categoria", () => {
    expect(mensagemCategoria("QUALQUER_OUTRO")).toMatch(/categoria/i);
  });

  it("mantém o contexto de categoria (não vaza termos de lançamento/reserva)", () => {
    // NOME_INVALIDO no mapeador de lançamento fala de 'reserva'; aqui, de 'categoria'.
    expect(mensagemCategoria("NOME_INVALIDO")).toContain("categoria");
    expect(mensagemCategoria("NOME_INVALIDO")).not.toMatch(/reserva|lançamento/i);
  });
});
