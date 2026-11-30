import { describe, expect, it } from "vitest";
import type { EstadoFinanceiro } from "@/domain";
import { executarRestauracao } from "../estado-financeiro-provider";
import { devePersistir, serializarEstado } from "../persistencia";

/**
 * Testa o núcleo PURO da restauração (sem React). A infra de testes é `node` (sem
 * jsdom/testing-library), então o provider injeta os efeitos e aqui verificamos o
 * contrato observável: gravar-antes-de-aplicar e feedback verdadeiro de persistência.
 */
function estado(idMov = "restaurado"): EstadoFinanceiro {
  return {
    config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
    movimentacoes: [
      {
        id: idMov,
        tipo: "saida",
        valor: 5_000,
        data: "2026-03-10",
        categoriaId: "materiais",
        status: "pendente",
      },
    ],
    reservas: [],
  };
}

describe("executarRestauracao", () => {
  it("persistência bem-sucedida: retorna persistido:true e substitui o estado", () => {
    const novo = estado();
    const gravado: string[] = [];
    const aplicado: EstadoFinanceiro[] = [];
    const avisos: string[] = [];

    const r = executarRestauracao(novo, {
      gravar: (t) => gravado.push(t),
      aplicar: (e) => aplicado.push(e),
      marcarIndisponivel: (m) => avisos.push(m),
    });

    expect(r).toEqual({ persistido: true });
    // O conteúdo gravado corresponde EXATAMENTE ao estado recebido.
    expect(gravado).toEqual([serializarEstado(novo)]);
    // Estado substituído integralmente (aplicar recebeu o estado restaurado).
    expect(aplicado).toEqual([novo]);
    // Sem aviso de indisponibilidade em caso de sucesso.
    expect(avisos).toEqual([]);
  });

  it("grava ANTES de aplicar o estado em memória", () => {
    const ordem: string[] = [];
    executarRestauracao(estado(), {
      gravar: () => ordem.push("gravar"),
      aplicar: () => ordem.push("aplicar"),
      marcarIndisponivel: () => ordem.push("indisponivel"),
    });
    expect(ordem).toEqual(["gravar", "aplicar"]);
  });

  it("falha de gravação: persistido:false, aplica mesmo assim e avisa — sem lançar", () => {
    const novo = estado();
    const aplicado: EstadoFinanceiro[] = [];
    const avisos: string[] = [];

    let r: { persistido: boolean } | undefined;
    expect(() => {
      r = executarRestauracao(novo, {
        gravar: () => {
          throw new Error("QuotaExceededError"); // localStorage falhando
        },
        aplicar: (e) => aplicado.push(e),
        marcarIndisponivel: (m) => avisos.push(m),
      });
    }).not.toThrow(); // não propaga a exceção para a interface

    expect(r).toEqual({ persistido: false }); // não anuncia persistência que não houve
    expect(aplicado).toEqual([novo]); // estado substituído mesmo com falha
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatch(/nesta sessão/i); // aviso coerente com a falha
  });

  it("estado anterior não é confundido com o restaurado", () => {
    const antigo = estado("antigo");
    const novo = estado("novo");
    const aplicado: EstadoFinanceiro[] = [];
    executarRestauracao(novo, {
      gravar: () => {},
      aplicar: (e) => aplicado.push(e),
      marcarIndisponivel: () => {},
    });
    // Aplica o novo, nunca o antigo.
    expect(aplicado[0]?.movimentacoes[0]?.id).toBe("novo");
    expect(aplicado[0]).not.toBe(antigo);
  });

  it("após falha, o gate de persistência impede regravação automática pelo efeito", () => {
    // `marcarIndisponivel` leva `persistenciaDisponivel` a false; o useEffect de
    // persistência do provider é gated por `devePersistir`, que então NÃO regrava —
    // não contradizendo o resultado síncrono da restauração.
    expect(devePersistir("pronto", false)).toBe(false);
    expect(devePersistir("pronto", true)).toBe(true);
  });
});
