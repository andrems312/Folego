/**
 * Tipos do domínio financeiro do Fôlego.
 *
 * REGRA DE OURO (ver DESIGN.md §2): valores monetários são SEMPRE armazenados
 * em centavos inteiros (`Centavos`). A conversão para reais e a formatação
 * pt-BR acontecem apenas na borda de apresentação (ver `money.ts`).
 *
 * Este módulo não depende de React nem de nenhuma camada de interface.
 */

/** Valor monetário em centavos inteiros. Ex.: R$ 12,34 => 1234. */
export type Centavos = number;

export type MovimentacaoTipo = "entrada" | "saida" | "retirada";

export type MovimentacaoStatus = "realizado" | "pendente";

export type FormaPagamento =
  | "pix"
  | "dinheiro"
  | "transferencia"
  | "cartao"
  | "outro";

/**
 * Uma movimentação de caixa. `valor` é sempre a magnitude positiva em centavos;
 * o sinal é dado por `tipo` (entrada = +, saida/retirada = −).
 */
export interface Movimentacao {
  id: string;
  tipo: MovimentacaoTipo;
  /** Magnitude total em centavos, sempre >= 0. */
  valor: Centavos;
  /** Data ISO `YYYY-MM-DD`. Para `pendente`, é o vencimento/previsão. */
  data: string;
  categoriaId: string;
  status: MovimentacaoStatus;
  /**
   * Quanto já foi efetivamente pago desta conta (saída/retirada), em centavos.
   * Suporta pagamento parcial (DESIGN.md §2.4): `saldoPendente = valor − valorPago`.
   * Invariante mantido pelas operações: `status === "realizado"` sse, e somente se,
   * `valorPago === valor` (conta quitada). Ausente => modelo atômico (ver `movimentacao.ts`).
   */
  valorPago?: Centavos | null;
  /**
   * Quanto esta conta já drenou da reserva vinculada, em centavos (suporte a
   * estorno exato — Entrega 3.1). Acumulado por `registrarPagamento` com a mesma
   * `baixa = min(valor, saldoAtual)` aplicada à reserva; zerado por `estornarMovimentacao`.
   *
   * Semântica dos três casos (NÃO confundir ausência com zero):
   *  - ausente/`null`: histórico SEM rastreamento (pagamento registrado antes desta
   *    feature). O quanto saiu da reserva é desconhecido e irrecuperável — o estorno
   *    de uma conta vinculada assim é bloqueado (`RESERVA_NAO_RASTREAVEL`).
   *  - `0`: consumo conhecido e igual a zero (ex.: paga com a reserva vazia). O estorno
   *    procede e não altera a reserva.
   *  - `> 0`: consumo conhecido; o estorno devolve exatamente este valor à reserva.
   * Invariante (validação de fronteira): `reservaConsumida <= valorPago`.
   */
  reservaConsumida?: Centavos | null;
  formaPagamento?: FormaPagamento | null;
  /** Vínculo opcional com uma reserva (anti-dupla-contagem, ver DESIGN.md §2.4). */
  reservaId?: string | null;
  descricao?: string | null;
}

/** Envelope virtual dentro do caixa único (ver DESIGN.md §2.1). */
export interface Reserva {
  id: string;
  nome: string;
  /** Meta opcional de quanto se quer guardar. */
  alvo?: Centavos | null;
  /** Quanto já foi separado neste envelope. */
  saldoAtual: Centavos;
}

/**
 * Categoria de lançamento gerenciável pelo usuário (Entrega 2.9 / Etapa E).
 * `tipo` separa entrada/saída/retirada; `ativa` permite ocultar sem apagar
 * (soft-delete) — preservando o histórico de movimentações que a referenciam.
 */
export interface Categoria {
  id: string;
  nome: string;
  tipo: MovimentacaoTipo;
  ativa: boolean;
}

/** Dados para criar uma categoria (o id é gerado na borda). */
export interface NovaCategoria {
  id: string;
  nome: string;
  tipo: MovimentacaoTipo;
}

/** Alterações permitidas numa categoria (renomear). Tipo e id são imutáveis. */
export interface AlteracoesCategoria {
  nome?: string;
}

export interface ConfigFinanceira {
  /** Saldo de abertura: ponto de partida, NÃO é uma receita (ver DESIGN.md §2 regra 1). */
  saldoAbertura: Centavos;
  /** Folga mínima que o app mantém de lado. Começa em 0. */
  margemSeguranca: Centavos;
  /**
   * Onboarding já concluído? Opcional por compatibilidade: estados persistidos
   * anteriores não têm este campo (ausente/`false` = ainda não concluído). A
   * migração (Etapa B) e o provider cuidarão do comportamento de primeiro uso.
   */
  onboardingConcluido?: boolean;
}

/** Estado financeiro completo — a entrada de todas as funções de cálculo. */
export interface EstadoFinanceiro {
  config: ConfigFinanceira;
  movimentacoes: Movimentacao[];
  reservas: Reserva[];
  /**
   * Categorias gerenciáveis. Opcional por compatibilidade: estados persistidos
   * anteriores (v1/v2) não têm o campo — a migração para v3 adiciona os padrões, e
   * o resolvedor de nome cai nos padrões quando ausente (ver `domain/categorias.ts`).
   */
  categorias?: Categoria[];
}

/** Resumo consolidado — o que o dashboard consome (ver DESIGN.md §2.3). */
export interface ResumoFinanceiro {
  saldoAbertura: Centavos;
  /** Dinheiro que já entrou menos o que já saiu de fato. */
  saldoReal: Centavos;
  entradasRealizadas: Centavos;
  saidasRealizadas: Centavos;
  retiradasRealizadas: Centavos;
  /** Entradas pendentes — NUNCA somadas ao saldo/disponível. */
  entradasPrevistas: Centavos;
  /** Total de saídas/retiradas pendentes (bruto). */
  contasPendentes: Centavos;
  /** Parte das contas pendentes não coberta por reservas (anti-dupla-contagem). */
  contasPendentesNaoCobertas: Centavos;
  totalReservas: Centavos;
  margemSeguranca: Centavos;
  /** Reservas + contas pendentes não cobertas. */
  comprometido: Centavos;
  /** saldoReal − comprometido − margem. Pode ser negativo (uso interno). */
  livreBruto: Centavos;
  /** O indicador "Livre pra usar": livreBruto com piso em 0. */
  livreParaUsar: Centavos;
  /** Quanto falta cobrir quando livreBruto < 0. Caso contrário, 0. */
  deficit: Centavos;
  emDeficit: boolean;
}
