import { describe, expect, it } from "vitest";
import { saldoReal, totalReservas } from "../calculations";
import { saldoPendente, valorPago } from "../movimentacao";
import {
  adicionarMovimentacao,
  estornarMovimentacao,
  receberEntrada,
  registrarPagamento,
  type ResultadoOperacao,
} from "../operations";
import { projetarCaixa } from "../projection";
import type { EstadoFinanceiro, Movimentacao } from "../types";
import { carregarEstadoFinanceiro, validarEstadoFinanceiro } from "../validation";

/**
 * Estorno de pagamento/recebimento (Entrega 3.1-B) — camada de domínio.
 *
 * Verifica reversão total e atômica, restauração exata da reserva via
 * `reservaConsumida`, bloqueio honesto de registros legados vinculados e coerência
 * com saldo, projeção e validação de fronteira.
 */

function ok(r: ResultadoOperacao): EstadoFinanceiro {
  if (!r.ok) throw new Error(`esperava sucesso, veio: ${r.codigo} ${r.erro}`);
  return r.estado;
}

function base(saldoAbertura = 100_000): EstadoFinanceiro {
  return {
    config: { saldoAbertura, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    movimentacoes: [],
  };
}

/** Snapshot estrutural para provar que um caminho de erro não alterou a entrada. */
function snap(e: EstadoFinanceiro): string {
  return JSON.stringify(e);
}

/** Conta/retirada vinculada e paga pela via REAL (registrarPagamento grava o rastreador). */
function contaVinculadaPaga(opts: {
  tipo?: "saida" | "retirada";
  reservaSaldo: number;
  valorConta: number;
  pago: number;
}): { estado: EstadoFinanceiro; id: string } {
  const e0: EstadoFinanceiro = {
    config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [{ id: "r1", nome: "Impostos", saldoAtual: opts.reservaSaldo }],
    movimentacoes: [],
  };
  const e1 = ok(
    adicionarMovimentacao(e0, {
      id: "c1",
      tipo: opts.tipo ?? "saida",
      valor: opts.valorConta,
      data: "2026-03-01",
      categoriaId: "materiais",
      status: "pendente",
      reservaId: "r1",
    }),
  );
  const e2 = ok(registrarPagamento(e1, "c1", opts.pago));
  return { estado: e2, id: "c1" };
}

/** Acha uma movimentação pelo id (helper de leitura). */
function mov(e: EstadoFinanceiro, id: string): Movimentacao {
  const m = e.movimentacoes.find((x) => x.id === id);
  if (!m) throw new Error(`movimentação ${id} não encontrada`);
  return m;
}

describe("estornarMovimentacao — reversão de conta/retirada", () => {
  it("conta totalmente paga: volta a pendente, zera valorPago e devolve o saldo", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "c1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-01",
        categoriaId: "materiais",
        status: "pendente",
      }),
    );
    const pago = ok(registrarPagamento(e1, "c1", 10_000));
    expect(mov(pago, "c1").status).toBe("realizado");
    expect(saldoReal(pago)).toBe(90_000);

    const est = ok(estornarMovimentacao(pago, "c1"));
    expect(mov(est, "c1").status).toBe("pendente");
    expect(valorPago(mov(est, "c1"))).toBe(0);
    expect(saldoReal(est)).toBe(100_000);
    // Imutabilidade: a entrada não foi tocada.
    expect(mov(pago, "c1").valorPago).toBe(10_000);
  });

  it("conta parcialmente paga: estorno é TOTAL (zera todo o pago)", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "c1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-01",
        categoriaId: "materiais",
        status: "pendente",
      }),
    );
    const parcial = ok(registrarPagamento(e1, "c1", 4_000));
    expect(valorPago(mov(parcial, "c1"))).toBe(4_000);
    expect(saldoReal(parcial)).toBe(96_000);

    const est = ok(estornarMovimentacao(parcial, "c1"));
    expect(valorPago(mov(est, "c1"))).toBe(0);
    expect(saldoPendente(mov(est, "c1"))).toBe(10_000);
    expect(saldoReal(est)).toBe(100_000);
  });

  it("retirada não vinculada: segue as mesmas regras da conta", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "ret1",
        tipo: "retirada",
        valor: 7_000,
        data: "2026-03-01",
        categoriaId: "retirada",
        status: "pendente",
      }),
    );
    const pago = ok(registrarPagamento(e1, "ret1", 7_000));
    expect(saldoReal(pago)).toBe(93_000);
    const est = ok(estornarMovimentacao(pago, "ret1"));
    expect(mov(est, "ret1").status).toBe("pendente");
    expect(saldoReal(est)).toBe(100_000);
  });
});

describe("estornarMovimentacao — entrada recebida", () => {
  it("entrada recebida volta a prevista (pendente) e sai do saldo", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "e1",
        tipo: "entrada",
        valor: 20_000,
        data: "2026-03-01",
        categoriaId: "servicos",
        status: "pendente",
      }),
    );
    const recebida = ok(receberEntrada(e1, "e1"));
    expect(saldoReal(recebida)).toBe(120_000);

    const est = ok(estornarMovimentacao(recebida, "e1"));
    expect(mov(est, "e1").status).toBe("pendente");
    expect(saldoReal(est)).toBe(100_000);
    // Entrada nunca ganha valorPago nem reservaConsumida.
    expect(mov(est, "e1").valorPago ?? null).toBeNull();
    expect(mov(est, "e1").reservaConsumida ?? null).toBeNull();
  });
});

describe("estornarMovimentacao — reserva vinculada (restauração exata)", () => {
  it("devolve EXATAMENTE o consumido: reserva 10.000, baixa 8.000 → volta a 10.000", () => {
    const { estado, id } = contaVinculadaPaga({
      reservaSaldo: 10_000,
      valorConta: 30_000,
      pago: 8_000,
    });
    expect(totalReservas(estado)).toBe(2_000); // 10.000 − 8.000
    expect(mov(estado, id).reservaConsumida).toBe(8_000);

    const est = ok(estornarMovimentacao(estado, id));
    expect(totalReservas(est)).toBe(10_000); // restaurada ao original
    expect(mov(est, id).reservaConsumida).toBe(0);
    expect(valorPago(mov(est, id))).toBe(0);
    expect(mov(est, id).status).toBe("pendente");
  });

  it("clamp: reserva 5.000 < pago 8.000 → consumiu só 5.000 e devolve só 5.000 (sem dinheiro fantasma)", () => {
    const { estado, id } = contaVinculadaPaga({
      reservaSaldo: 5_000,
      valorConta: 30_000,
      pago: 8_000,
    });
    expect(totalReservas(estado)).toBe(0); // esvaziou
    expect(mov(estado, id).reservaConsumida).toBe(5_000); // min(8.000, 5.000)

    const est = ok(estornarMovimentacao(estado, id));
    expect(totalReservas(est)).toBe(5_000); // volta ao original, NUNCA 8.000
  });

  it("rastreador igual a ZERO (paga com reserva vazia): estorno procede sem tocar a reserva", () => {
    const { estado, id } = contaVinculadaPaga({
      reservaSaldo: 0,
      valorConta: 30_000,
      pago: 8_000,
    });
    expect(mov(estado, id).reservaConsumida).toBe(0); // conhecido = 0, NÃO ausente
    expect(totalReservas(estado)).toBe(0);

    const est = ok(estornarMovimentacao(estado, id)); // não bloqueia: 0 é conhecido
    expect(totalReservas(est)).toBe(0); // inalterada
    expect(valorPago(mov(est, id))).toBe(0);
    expect(mov(est, id).reservaConsumida).toBe(0);
  });

  it("retirada vinculada: restaura a reserva como a conta", () => {
    const { estado, id } = contaVinculadaPaga({
      tipo: "retirada",
      reservaSaldo: 10_000,
      valorConta: 30_000,
      pago: 6_000,
    });
    expect(mov(estado, id).reservaConsumida).toBe(6_000);
    const est = ok(estornarMovimentacao(estado, id));
    expect(totalReservas(est)).toBe(10_000);
  });

  it("acumula em pagamentos parciais sucessivos e devolve o total no estorno", () => {
    const e0: EstadoFinanceiro = {
      config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
      reservas: [{ id: "r1", nome: "Impostos", saldoAtual: 10_000 }],
      movimentacoes: [],
    };
    const e1 = ok(
      adicionarMovimentacao(e0, {
        id: "c1",
        tipo: "saida",
        valor: 30_000,
        data: "2026-03-01",
        categoriaId: "materiais",
        status: "pendente",
        reservaId: "r1",
      }),
    );
    const p1 = ok(registrarPagamento(e1, "c1", 3_000)); // baixa 3.000 → reserva 7.000
    expect(mov(p1, "c1").reservaConsumida).toBe(3_000);
    const p2 = ok(registrarPagamento(p1, "c1", 5_000)); // baixa min(5.000,7.000)=5.000 → reserva 2.000
    expect(mov(p2, "c1").reservaConsumida).toBe(8_000); // 3.000 + 5.000
    expect(valorPago(mov(p2, "c1"))).toBe(8_000);
    expect(totalReservas(p2)).toBe(2_000);

    const est = ok(estornarMovimentacao(p2, "c1"));
    expect(totalReservas(est)).toBe(10_000); // 2.000 + 8.000
    expect(mov(est, "c1").reservaConsumida).toBe(0);
  });
});

describe("estornarMovimentacao — dados legados", () => {
  it("legado vinculado SEM rastreador: bloqueia com RESERVA_NAO_RASTREAVEL e não altera o estado", () => {
    const legado: EstadoFinanceiro = {
      config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
      reservas: [{ id: "r1", nome: "Impostos", saldoAtual: 2_000 }],
      movimentacoes: [
        {
          id: "c1",
          tipo: "saida",
          valor: 30_000,
          data: "2026-03-01",
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          reservaId: "r1",
          // SEM reservaConsumida — histórico anterior à feature.
        },
      ],
    };
    const antes = snap(legado);
    const r = estornarMovimentacao(legado, "c1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("RESERVA_NAO_RASTREAVEL");
    expect(snap(legado)).toBe(antes); // estado de entrada intacto
  });

  it("legado pago SEM reserva: estorno é permitido normalmente", () => {
    const legado: EstadoFinanceiro = {
      config: { saldoAbertura: 100_000, margemSeguranca: 0, onboardingConcluido: true },
      reservas: [],
      movimentacoes: [
        {
          id: "c1",
          tipo: "saida",
          valor: 30_000,
          data: "2026-03-01",
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 8_000,
          // sem reservaId, sem reservaConsumida
        },
      ],
    };
    const est = ok(estornarMovimentacao(legado, "c1"));
    expect(valorPago(mov(est, "c1"))).toBe(0);
    expect(mov(est, "c1").status).toBe("pendente");
    // Não introduz o campo onde ele não existia.
    expect("reservaConsumida" in mov(est, "c1")).toBe(false);
  });
});

describe("estornarMovimentacao — caminhos de erro e idempotência", () => {
  it("movimentação inexistente: MOVIMENTACAO_INEXISTENTE, estado intacto", () => {
    const e = base();
    const antes = snap(e);
    const r = estornarMovimentacao(e, "nao-existe");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("MOVIMENTACAO_INEXISTENTE");
    expect(snap(e)).toBe(antes);
  });

  it("entrada prevista: NADA_A_ESTORNAR", () => {
    const e = ok(
      adicionarMovimentacao(base(), {
        id: "e1",
        tipo: "entrada",
        valor: 20_000,
        data: "2026-03-01",
        categoriaId: "servicos",
        status: "pendente",
      }),
    );
    const antes = snap(e);
    const r = estornarMovimentacao(e, "e1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("NADA_A_ESTORNAR");
    expect(snap(e)).toBe(antes);
  });

  it("conta pendente sem pagamento: NADA_A_ESTORNAR", () => {
    const e = ok(
      adicionarMovimentacao(base(), {
        id: "c1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-01",
        categoriaId: "materiais",
        status: "pendente",
      }),
    );
    const r = estornarMovimentacao(e, "c1");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.codigo).toBe("NADA_A_ESTORNAR");
  });

  it("estorno duplo: o segundo retorna NADA_A_ESTORNAR e não altera o estado", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "c1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-01",
        categoriaId: "materiais",
        status: "pendente",
      }),
    );
    const pago = ok(registrarPagamento(e1, "c1", 10_000));
    const est = ok(estornarMovimentacao(pago, "c1"));
    const antes = snap(est);
    const r2 = estornarMovimentacao(est, "c1");
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.codigo).toBe("NADA_A_ESTORNAR");
    expect(snap(est)).toBe(antes);
  });

  it("atomicidade: nenhum caminho de erro altera a entrada (varredura)", () => {
    // Reúne os cenários de erro e confirma estado byte-idêntico.
    const casos: EstadoFinanceiro[] = [
      base(),
      ok(
        adicionarMovimentacao(base(), {
          id: "c1",
          tipo: "saida",
          valor: 10_000,
          data: "2026-03-01",
          categoriaId: "materiais",
          status: "pendente",
        }),
      ),
    ];
    for (const e of casos) {
      const antes = snap(e);
      estornarMovimentacao(e, "c1"); // inexistente OU nada-a-estornar
      expect(snap(e)).toBe(antes);
    }
  });
});

describe("estorno — coerência com validação e projeção", () => {
  it("estado pós-estorno é aceito por carregarEstadoFinanceiro", () => {
    const { estado, id } = contaVinculadaPaga({
      reservaSaldo: 10_000,
      valorConta: 30_000,
      pago: 8_000,
    });
    const est = ok(estornarMovimentacao(estado, id));
    expect(() => carregarEstadoFinanceiro(est)).not.toThrow();
  });

  it("validação rejeita reservaConsumida > valorPago", () => {
    const ruim: EstadoFinanceiro = {
      config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
      reservas: [{ id: "r1", nome: "Impostos", saldoAtual: 0 }],
      movimentacoes: [
        {
          id: "c1",
          tipo: "saida",
          valor: 30_000,
          data: "2026-03-01",
          categoriaId: "materiais",
          status: "pendente",
          valorPago: 5_000,
          reservaConsumida: 8_000, // > valorPago
          reservaId: "r1",
        },
      ],
    };
    const r = validarEstadoFinanceiro(ruim);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros.some((m) => /reservaConsumida/.test(m))).toBe(true);
    expect(() => carregarEstadoFinanceiro(ruim)).toThrow();
  });

  it("registros antigos sem reservaConsumida continuam válidos", () => {
    const antigo: EstadoFinanceiro = {
      config: { saldoAbertura: 50_000, margemSeguranca: 0 },
      reservas: [],
      movimentacoes: [
        {
          id: "c1",
          tipo: "saida",
          valor: 10_000,
          data: "2026-03-01",
          categoriaId: "materiais",
          status: "realizado",
          valorPago: 10_000,
          // sem reservaConsumida
        },
      ],
    };
    expect(() => carregarEstadoFinanceiro(antigo)).not.toThrow();
  });

  it("projeção pós-estorno reflete a conta novamente pendente", () => {
    const e1 = ok(
      adicionarMovimentacao(base(), {
        id: "c1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-03",
        categoriaId: "materiais",
        status: "pendente",
      }),
    );
    const pago = ok(registrarPagamento(e1, "c1", 10_000)); // quitada, sai da projeção
    const projPago = projetarCaixa(pago, { horizonteDias: 7, hoje: "2026-03-01" });
    expect(projPago.dias[2]?.saidasNoDia).toBe(0);
    expect(projPago.dias[0]?.saldoConfirmado).toBe(90_000);

    const est = ok(estornarMovimentacao(pago, "c1")); // volta a pendente no dia 03
    const projEst = projetarCaixa(est, { horizonteDias: 7, hoje: "2026-03-01" });
    expect(projEst.dias[0]?.saldoConfirmado).toBe(100_000); // hoje, antes do vencimento
    expect(projEst.dias[2]?.saidasNoDia).toBe(10_000); // batimento no dia 03
    expect(projEst.dias[2]?.saldoConfirmado).toBe(90_000); // desce após o vencimento
  });
});
