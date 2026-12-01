/**
 * Operações de domínio — transições de estado puras, imutáveis e validadas.
 *
 * API pública ÚNICA e segura: toda operação que pode receber dados inválidos
 * retorna um `ResultadoOperacao` discriminado — ou `{ ok: true, estado }`, ou
 * `{ ok: false, codigo, erro }`. Nunca há mutação parcial: em caso de erro, o
 * estado de entrada permanece intacto (atomicidade — regra 6).
 */
import { ehDataValida } from "./data";
import { afetouSaldoReal, saldoPendente, valorPago } from "./movimentacao";
import type {
  AlteracoesCategoria,
  Categoria,
  Centavos,
  EstadoFinanceiro,
  FormaPagamento,
  Movimentacao,
  MovimentacaoStatus,
  MovimentacaoTipo,
  NovaCategoria,
  Reserva,
} from "./types";

export type CodigoErro =
  | "VALOR_INVALIDO"
  | "MOVIMENTACAO_INEXISTENTE"
  | "MOVIMENTACAO_NAO_PAGAVEL"
  | "CONTA_JA_QUITADA"
  | "VALOR_ACIMA_DO_PENDENTE"
  | "RESERVA_INEXISTENTE"
  | "VALOR_ACIMA_DO_SALDO_RESERVA"
  | "VINCULO_INVALIDO"
  | "VINCULO_BLOQUEADO"
  | "MOVIMENTACAO_COM_PAGAMENTO"
  | "VALOR_ABAIXO_DO_PAGO"
  | "DATA_INVALIDA"
  | "ID_INVALIDO"
  | "ID_DUPLICADO"
  | "CATEGORIA_INVALIDA"
  | "MOVIMENTACAO_NAO_RECEBIVEL"
  | "ENTRADA_JA_RECEBIDA"
  | "NOME_INVALIDO"
  | "ALVO_INVALIDO"
  | "RESERVA_COM_VINCULO"
  | "CATEGORIA_INEXISTENTE"
  | "CATEGORIA_DUPLICADA"
  | "CATEGORIA_NOME_DUPLICADO"
  | "NADA_A_ESTORNAR"
  | "RESERVA_NAO_RASTREAVEL";

export type ResultadoOperacao =
  | { ok: true; estado: EstadoFinanceiro }
  | { ok: false; codigo: CodigoErro; erro: string };

function erro(codigo: CodigoErro, mensagem: string): ResultadoOperacao {
  return { ok: false, codigo, erro: mensagem };
}

function ePositivoInteiro(valor: Centavos): boolean {
  return Number.isInteger(valor) && valor > 0;
}

function mapReserva(
  e: EstadoFinanceiro,
  reservaId: string,
  fn: (r: Reserva) => Reserva,
): EstadoFinanceiro {
  return {
    ...e,
    reservas: e.reservas.map((r) => (r.id === reservaId ? fn(r) : r)),
  };
}

/* ======================================================================
 * Pagamento (parcial ou integral)
 * ==================================================================== */

/**
 * Registra um pagamento (parcial ou integral) de uma conta pendente.
 *
 * Valida ANTES de mudar qualquer estado: valor inteiro positivo; movimentação
 * existente e pagável; conta não quitada; valor ≤ saldo pendente; vínculo válido.
 * Efeito: `valorPago` sobe; `status` vira `realizado` só quando quita; o saldo
 * real cai só pelo valor pago; se vinculada, a reserva baixa `min(valor, saldoReserva)`.
 */
export function registrarPagamento(
  e: EstadoFinanceiro,
  movimentacaoId: string,
  valor: Centavos,
): ResultadoOperacao {
  if (!ePositivoInteiro(valor)) {
    return erro(
      "VALOR_INVALIDO",
      "O valor do pagamento precisa ser um número inteiro positivo em centavos.",
    );
  }

  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) {
    return erro("MOVIMENTACAO_INEXISTENTE", "A movimentação informada não existe.");
  }
  if (mov.tipo !== "saida" && mov.tipo !== "retirada") {
    return erro(
      "MOVIMENTACAO_NAO_PAGAVEL",
      "Só contas (saída ou retirada) podem ser pagas.",
    );
  }

  const pendente = saldoPendente(mov);
  if (pendente <= 0) {
    return erro("CONTA_JA_QUITADA", "Esta conta já está totalmente paga.");
  }
  if (valor > pendente) {
    return erro(
      "VALOR_ACIMA_DO_PENDENTE",
      "O pagamento excede o saldo pendente da conta.",
    );
  }
  if (mov.reservaId) {
    const reserva = e.reservas.find((r) => r.id === mov.reservaId);
    if (!reserva) {
      return erro(
        "VINCULO_INVALIDO",
        "A conta está vinculada a uma reserva que não existe.",
      );
    }
  }

  const novoValorPago = valorPago(mov) + valor;
  const quitada = novoValorPago >= mov.valor;

  // Baixa efetiva na reserva vinculada (mesma regra de sempre: nunca além do saldo
  // guardado). Calculada aqui para registrá-la em `reservaConsumida` e assim permitir
  // um estorno exato (Entrega 3.1) — o valor consumido deixa de ser esquecido.
  const reservaVinculada = mov.reservaId
    ? e.reservas.find((r) => r.id === mov.reservaId)
    : undefined;
  const baixa = reservaVinculada
    ? Math.min(valor, reservaVinculada.saldoAtual)
    : 0;

  let estado: EstadoFinanceiro = {
    ...e,
    movimentacoes: e.movimentacoes.map((m) =>
      m.id === movimentacaoId
        ? {
            ...m,
            valorPago: novoValorPago,
            status: quitada ? ("realizado" as const) : ("pendente" as const),
            // Só rastreia quando há vínculo; acumula entre pagamentos parciais.
            ...(mov.reservaId
              ? { reservaConsumida: (m.reservaConsumida ?? 0) + baixa }
              : {}),
          }
        : m,
    ),
  };

  if (reservaVinculada && baixa > 0) {
    estado = mapReserva(estado, reservaVinculada.id, (r) => ({
      ...r,
      saldoAtual: r.saldoAtual - baixa,
    }));
  }

  return { ok: true, estado };
}

/**
 * Conveniência: paga integralmente o saldo pendente de uma conta. Delega a
 * `registrarPagamento` (atalho de pagamento, não uma segunda API de reserva).
 * Mantém a assinatura histórica (`EstadoFinanceiro`); em erro, devolve o estado
 * inalterado.
 */
export function pagarConta(
  e: EstadoFinanceiro,
  movimentacaoId: string,
): EstadoFinanceiro {
  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) return e;
  const pendente = saldoPendente(mov);
  if (pendente <= 0) return e;
  const resultado = registrarPagamento(e, movimentacaoId, pendente);
  return resultado.ok ? resultado.estado : e;
}

/* ======================================================================
 * Reservas — API pública ÚNICA (regra 4)
 * ==================================================================== */

/**
 * Guardar em uma reserva (envelope virtual). NÃO é saída de dinheiro: o saldo
 * real não muda; só aumenta o envelope — logo o comprometido sobe e o "Livre pra
 * usar" desce. Rejeita valor inválido e reserva inexistente.
 */
export function guardarNaReserva(
  e: EstadoFinanceiro,
  reservaId: string,
  valor: Centavos,
): ResultadoOperacao {
  if (!ePositivoInteiro(valor)) {
    return erro("VALOR_INVALIDO", "O valor a guardar precisa ser inteiro positivo.");
  }
  if (!e.reservas.some((r) => r.id === reservaId)) {
    return erro("RESERVA_INEXISTENTE", "A reserva informada não existe.");
  }
  return {
    ok: true,
    estado: mapReserva(e, reservaId, (r) => ({
      ...r,
      saldoAtual: r.saldoAtual + valor,
    })),
  };
}

/**
 * Resgatar de uma reserva (desfazer a separação). Também não mexe no saldo real.
 * Rejeita valor inválido, reserva inexistente e resgate acima do saldo guardado —
 * nunca deixa o envelope negativo.
 */
export function resgatarDaReserva(
  e: EstadoFinanceiro,
  reservaId: string,
  valor: Centavos,
): ResultadoOperacao {
  if (!ePositivoInteiro(valor)) {
    return erro("VALOR_INVALIDO", "O valor a resgatar precisa ser inteiro positivo.");
  }
  const reserva = e.reservas.find((r) => r.id === reservaId);
  if (!reserva) {
    return erro("RESERVA_INEXISTENTE", "A reserva informada não existe.");
  }
  if (valor > reserva.saldoAtual) {
    return erro(
      "VALOR_ACIMA_DO_SALDO_RESERVA",
      "O resgate excede o saldo guardado na reserva.",
    );
  }
  return {
    ok: true,
    estado: mapReserva(e, reservaId, (r) => ({
      ...r,
      saldoAtual: r.saldoAtual - valor,
    })),
  };
}

/* ======================================================================
 * Reservas — gestão (criar / editar / excluir) — Entrega 2.7 / Etapa A
 *
 * Operações puras, validadas e atômicas, no mesmo padrão `ResultadoOperacao`.
 * `alvo` é apenas meta de apresentação (não entra em nenhum cálculo financeiro).
 * `saldoAtual` NÃO é alterado por estas operações (só por guardar/resgatar).
 * ==================================================================== */

/** Dados para criar uma reserva. O `id` é gerado na borda (operação pura). */
export interface NovaReserva {
  id: string;
  nome: string;
  /** Meta opcional (centavos). Apenas apresentação; não afeta saldo/projeção. */
  alvo?: Centavos | null;
}

/** Campos editáveis de uma reserva (nunca `saldoAtual`, que é derivado de guardar/resgatar). */
export interface AlteracoesReserva {
  nome?: string;
  alvo?: Centavos | null;
}

/** Valida uma meta opcional: ausente (null) ou inteiro positivo em centavos. */
function alvoValido(alvo: Centavos | null): boolean {
  return alvo === null || ePositivoInteiro(alvo);
}

/**
 * Cria uma reserva nova (envelope virtual) com `saldoAtual` zerado. Rejeita id
 * vazio/duplicado, nome vazio e meta inválida. Não altera o estado de entrada.
 */
export function criarReserva(
  e: EstadoFinanceiro,
  dados: NovaReserva,
): ResultadoOperacao {
  if (typeof dados.id !== "string" || dados.id.trim() === "") {
    return erro("ID_INVALIDO", "A reserva precisa de um id não-vazio.");
  }
  if (e.reservas.some((r) => r.id === dados.id)) {
    return erro("ID_DUPLICADO", "Já existe uma reserva com este id.");
  }
  const nome = typeof dados.nome === "string" ? dados.nome.trim() : "";
  if (nome === "") {
    return erro("NOME_INVALIDO", "Dê um nome para a reserva.");
  }
  const alvo = dados.alvo ?? null;
  if (!alvoValido(alvo)) {
    return erro("ALVO_INVALIDO", "A meta precisa ser um valor inteiro positivo em centavos.");
  }

  const nova: Reserva = { id: dados.id, nome, alvo, saldoAtual: 0 };
  return { ok: true, estado: { ...e, reservas: [...e.reservas, nova] } };
}

/**
 * Edita nome e/ou meta de uma reserva, preservando `saldoAtual` e `id`. Só altera
 * os campos informados. Rejeita reserva inexistente, nome vazio e meta inválida.
 */
export function editarReserva(
  e: EstadoFinanceiro,
  reservaId: string,
  alteracoes: AlteracoesReserva,
): ResultadoOperacao {
  const reserva = e.reservas.find((r) => r.id === reservaId);
  if (!reserva) {
    return erro("RESERVA_INEXISTENTE", "A reserva informada não existe.");
  }

  let nome = reserva.nome;
  if (alteracoes.nome !== undefined) {
    const candidato = typeof alteracoes.nome === "string" ? alteracoes.nome.trim() : "";
    if (candidato === "") {
      return erro("NOME_INVALIDO", "Dê um nome para a reserva.");
    }
    nome = candidato;
  }

  let alvo = reserva.alvo ?? null;
  if (alteracoes.alvo !== undefined) {
    if (!alvoValido(alteracoes.alvo)) {
      return erro("ALVO_INVALIDO", "A meta precisa ser um valor inteiro positivo em centavos.");
    }
    alvo = alteracoes.alvo;
  }

  const atualizada: Reserva = { ...reserva, nome, alvo };
  return {
    ok: true,
    estado: {
      ...e,
      reservas: e.reservas.map((r) => (r.id === reservaId ? atualizada : r)),
    },
  };
}

/**
 * Exclui uma reserva. BLOQUEIA (regra aprovada) quando QUALQUER movimentação ainda
 * aponta para ela (`reservaId`), independente de estar paga — para não deixar
 * contas com vínculo órfão. Sem vínculo, remove a reserva: o saldo guardado deixa
 * de estar comprometido e volta a compor o "Livre pra usar". Não mexe no saldo real
 * nem cria movimentação fictícia.
 */
export function excluirReserva(
  e: EstadoFinanceiro,
  reservaId: string,
): ResultadoOperacao {
  const reserva = e.reservas.find((r) => r.id === reservaId);
  if (!reserva) {
    return erro("RESERVA_INEXISTENTE", "A reserva informada não existe.");
  }
  if (e.movimentacoes.some((m) => m.reservaId === reservaId)) {
    return erro(
      "RESERVA_COM_VINCULO",
      "Esta reserva está vinculada a uma conta e não pode ser excluída. Desvincule a conta antes.",
    );
  }
  return {
    ok: true,
    estado: { ...e, reservas: e.reservas.filter((r) => r.id !== reservaId) },
  };
}

/* ======================================================================
 * Exclusão e edição seguras (regras 1, 2, 3)
 * ==================================================================== */

/**
 * Exclui uma movimentação. REJEITA (regra 2) quando ela já afetou o saldo real —
 * entrada recebida ou conta com qualquer valor pago — para não apagar dinheiro
 * que já entrou/saiu do caixa (regra 1). Movimentações ainda sem efeito (entrada
 * prevista, conta pendente sem pagamento) podem ser excluídas.
 */
export function excluirMovimentacao(
  e: EstadoFinanceiro,
  movimentacaoId: string,
): ResultadoOperacao {
  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) {
    return erro("MOVIMENTACAO_INEXISTENTE", "A movimentação informada não existe.");
  }
  if (afetouSaldoReal(mov)) {
    return erro(
      "MOVIMENTACAO_COM_PAGAMENTO",
      "Esta movimentação já afetou o saldo real (paga ou recebida) e não pode ser excluída. Edite ou estorne antes.",
    );
  }
  return {
    ok: true,
    estado: {
      ...e,
      movimentacoes: e.movimentacoes.filter((m) => m.id !== movimentacaoId),
    },
  };
}

/** Campos editáveis de uma movimentação (nunca `valorPago` nem `status`, que são derivados). */
export interface AlteracoesMovimentacao {
  valor?: Centavos;
  data?: string;
  categoriaId?: string;
  descricao?: string | null;
  formaPagamento?: FormaPagamento | null;
  reservaId?: string | null;
}

/**
 * Edita uma movimentação PRESERVANDO o histórico de pagamento (regra 3):
 *  - `valorPago` é mantido; nunca se edita o valor para abaixo do já pago;
 *  - o `status` é recalculado a partir de `valorPago` vs novo `valor` (coerência);
 *  - não permite trocar o vínculo de reserva de uma conta que já recebeu pagamento;
 *  - valida valor (inteiro ≥ 0), data e existência da reserva vinculada.
 */
export function editarMovimentacao(
  e: EstadoFinanceiro,
  movimentacaoId: string,
  alteracoes: AlteracoesMovimentacao,
): ResultadoOperacao {
  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) {
    return erro("MOVIMENTACAO_INEXISTENTE", "A movimentação informada não existe.");
  }

  const pago = valorPago(mov);
  const novoValor = alteracoes.valor ?? mov.valor;

  if (!Number.isInteger(novoValor) || novoValor < 0) {
    return erro("VALOR_INVALIDO", "O valor precisa ser um inteiro não-negativo em centavos.");
  }
  if (novoValor < pago) {
    return erro(
      "VALOR_ABAIXO_DO_PAGO",
      "O valor da conta não pode ficar abaixo do que já foi pago.",
    );
  }
  if (alteracoes.data !== undefined && !ehDataValida(alteracoes.data)) {
    return erro(
      "DATA_INVALIDA",
      "Data inválida: use AAAA-MM-DD com dia e mês que existam.",
    );
  }

  const novoReservaId =
    alteracoes.reservaId !== undefined ? alteracoes.reservaId : mov.reservaId ?? null;
  if (novoReservaId && !e.reservas.some((r) => r.id === novoReservaId)) {
    return erro("VINCULO_INVALIDO", "A reserva vinculada não existe.");
  }
  const trocaDeVinculo =
    alteracoes.reservaId !== undefined &&
    (alteracoes.reservaId ?? null) !== (mov.reservaId ?? null);
  if (pago > 0 && trocaDeVinculo) {
    return erro(
      "VINCULO_BLOQUEADO",
      "Não é possível trocar a reserva de uma conta que já recebeu pagamento.",
    );
  }

  const ehConta = mov.tipo === "saida" || mov.tipo === "retirada";
  const novoStatus = ehConta
    ? pago >= novoValor
      ? ("realizado" as const)
      : ("pendente" as const)
    : mov.status;

  const atualizada: Movimentacao = {
    ...mov,
    valor: novoValor,
    data: alteracoes.data ?? mov.data,
    categoriaId: alteracoes.categoriaId ?? mov.categoriaId,
    descricao: alteracoes.descricao !== undefined ? alteracoes.descricao : mov.descricao,
    formaPagamento:
      alteracoes.formaPagamento !== undefined
        ? alteracoes.formaPagamento
        : mov.formaPagamento,
    reservaId: novoReservaId,
    valorPago: mov.valorPago, // histórico preservado
    status: novoStatus,
  };

  return {
    ok: true,
    estado: {
      ...e,
      movimentacoes: e.movimentacoes.map((m) =>
        m.id === movimentacaoId ? atualizada : m,
      ),
    },
  };
}

/* ======================================================================
 * Criação e recebimento (Checkpoint 2 — Entrega 2.0)
 * ==================================================================== */

/**
 * Dados para criar uma movimentação. O `id` é fornecido pelo chamador, para que a
 * operação permaneça pura e determinística (a geração de id fica na borda).
 */
export interface NovaMovimentacao {
  id: string;
  tipo: MovimentacaoTipo;
  valor: Centavos;
  /** "AAAA-MM-DD" — guardada EXATAMENTE como informada (sem conversão de fuso). */
  data: string;
  categoriaId: string;
  status: MovimentacaoStatus;
  formaPagamento?: FormaPagamento | null;
  reservaId?: string | null;
  descricao?: string | null;
}

/**
 * Adiciona uma nova movimentação, validada e atômica.
 *
 * `valorPago` é DERIVADO do `status` (a criação não aceita pagamento parcial — isso
 * é feito depois por `registrarPagamento`, que não é duplicado aqui):
 *   - saída/retirada: `realizado` ⇒ valorPago = valor (quitada); `pendente` ⇒ 0;
 *   - entrada: sem valor pago (usa só `status`).
 *
 * Regras: `id` não-vazio e único; `valor` inteiro > 0; `categoriaId` não-vazio;
 * `data` no formato AAAA-MM-DD (guardada verbatim); `reservaId`, se informado, deve
 * existir e só vale para contas; não cria conta já paga (`realizado`) vinculada a
 * reserva (para usar reserva, crie `pendente` e pague com `registrarPagamento`).
 */
export function adicionarMovimentacao(
  e: EstadoFinanceiro,
  dados: NovaMovimentacao,
): ResultadoOperacao {
  if (typeof dados.id !== "string" || dados.id.trim() === "") {
    return erro("ID_INVALIDO", "A movimentação precisa de um id não-vazio.");
  }
  if (e.movimentacoes.some((m) => m.id === dados.id)) {
    return erro("ID_DUPLICADO", "Já existe uma movimentação com este id.");
  }
  if (!ePositivoInteiro(dados.valor)) {
    return erro("VALOR_INVALIDO", "O valor precisa ser um inteiro positivo em centavos.");
  }
  if (typeof dados.categoriaId !== "string" || dados.categoriaId.trim() === "") {
    return erro("CATEGORIA_INVALIDA", "Informe uma categoria.");
  }
  if (!ehDataValida(dados.data)) {
    return erro(
      "DATA_INVALIDA",
      "Data inválida: use AAAA-MM-DD com dia e mês que existam.",
    );
  }

  const ehConta = dados.tipo === "saida" || dados.tipo === "retirada";

  if (dados.reservaId != null) {
    if (!ehConta) {
      return erro(
        "VINCULO_INVALIDO",
        "Reservas vinculam-se a contas a pagar (saída/retirada), não a entradas.",
      );
    }
    if (!e.reservas.some((r) => r.id === dados.reservaId)) {
      return erro("VINCULO_INVALIDO", "A reserva vinculada não existe.");
    }
    if (dados.status === "realizado") {
      return erro(
        "VINCULO_BLOQUEADO",
        "Para vincular a uma reserva, crie a conta como pendente e registre o pagamento.",
      );
    }
  }

  const nova: Movimentacao = {
    id: dados.id,
    tipo: dados.tipo,
    valor: dados.valor,
    data: dados.data,
    categoriaId: dados.categoriaId,
    status: dados.status,
    valorPago: ehConta ? (dados.status === "realizado" ? dados.valor : 0) : null,
    formaPagamento: dados.formaPagamento ?? null,
    reservaId: dados.reservaId ?? null,
    descricao: dados.descricao ?? null,
  };

  return {
    ok: true,
    estado: { ...e, movimentacoes: [...e.movimentacoes, nova] },
  };
}

/**
 * Marca uma entrada prevista (pendente) como recebida (realizado), passando a
 * contar no saldo real. Atômica e validada.
 */
export function receberEntrada(
  e: EstadoFinanceiro,
  movimentacaoId: string,
): ResultadoOperacao {
  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) {
    return erro("MOVIMENTACAO_INEXISTENTE", "A movimentação informada não existe.");
  }
  if (mov.tipo !== "entrada") {
    return erro(
      "MOVIMENTACAO_NAO_RECEBIVEL",
      "Só entradas podem ser recebidas. Para contas, use o registro de pagamento.",
    );
  }
  if (mov.status !== "pendente") {
    return erro("ENTRADA_JA_RECEBIDA", "Esta entrada já foi recebida.");
  }
  return {
    ok: true,
    estado: {
      ...e,
      movimentacoes: e.movimentacoes.map((m) =>
        m.id === movimentacaoId ? { ...m, status: "realizado" as const } : m,
      ),
    },
  };
}

/* ======================================================================
 * Estorno — desfazer pagamento/recebimento (Entrega 3.1)
 *
 * Reverte de forma TOTAL e atômica uma ação que já afetou o saldo real
 * (complemento exato de `excluirMovimentacao`): entrada recebida volta a prevista;
 * conta/retirada paga (parcial ou totalmente) volta a pendente, com `valorPago` e
 * `reservaConsumida` zerados, devolvendo à reserva vinculada EXATAMENTE o valor
 * rastreado como consumido. Não cria lançamento espelho nem ledger — a própria
 * movimentação é preservada, apenas volta ao estado anterior ao pagamento.
 * ==================================================================== */

/**
 * Desfaz o pagamento/recebimento de uma movimentação. Valida tudo ANTES de alterar
 * qualquer estado (atomicidade): existência; se de fato afetou o saldo; e, para conta
 * vinculada, se o consumo da reserva é rastreável. Um registro legado vinculado (pago
 * antes do rastreador existir) é bloqueado com `RESERVA_NAO_RASTREAVEL` em vez de
 * adivinhar quanto devolver à reserva.
 */
export function estornarMovimentacao(
  e: EstadoFinanceiro,
  movimentacaoId: string,
): ResultadoOperacao {
  const mov = e.movimentacoes.find((m) => m.id === movimentacaoId);
  if (!mov) {
    return erro("MOVIMENTACAO_INEXISTENTE", "A movimentação informada não existe.");
  }
  if (!afetouSaldoReal(mov)) {
    return erro(
      "NADA_A_ESTORNAR",
      "Esta movimentação não tem pagamento nem recebimento para desfazer.",
    );
  }

  // Entrada recebida: reversão trivial — volta a prevista (sem valorPago, sem reserva).
  if (mov.tipo === "entrada") {
    return {
      ok: true,
      estado: {
        ...e,
        movimentacoes: e.movimentacoes.map((m) =>
          m.id === movimentacaoId ? { ...m, status: "pendente" as const } : m,
        ),
      },
    };
  }

  // Conta/retirada paga. `reservaConsumida` ausente/null com vínculo = histórico sem
  // rastreamento: o quanto saiu da reserva é irrecuperável, então bloqueia.
  const temVinculo = mov.reservaId != null;
  const consumoRastreado = mov.reservaConsumida;
  if (temVinculo && (consumoRastreado === undefined || consumoRastreado === null)) {
    return erro(
      "RESERVA_NAO_RASTREAVEL",
      "Esta conta foi paga numa versão anterior do app e não registramos quanto saiu da reserva. Para não deixar a reserva incorreta, não é possível desfazer automaticamente.",
    );
  }

  const consumo = consumoRastreado ?? 0;

  // Defensivo (integridade): há consumo a devolver, mas a reserva vinculada não existe.
  // Não ocorre em estado válido (o schema rejeita vínculo órfão e `excluirReserva`
  // impede excluir reserva vinculada); se ocorresse, desfazer sem creditar o valor
  // comprometeria a integridade financeira — então recusamos explicitamente.
  let reservaParaCreditar: Reserva | undefined;
  if (temVinculo && consumo > 0) {
    reservaParaCreditar = e.reservas.find((r) => r.id === mov.reservaId);
    if (!reservaParaCreditar) {
      return erro(
        "VINCULO_INVALIDO",
        "A conta está vinculada a uma reserva que não existe; não é possível desfazer com segurança.",
      );
    }
  }

  // --- Tudo validado: constrói o novo estado imutável. ---
  // Só introduz `reservaConsumida: 0` onde o campo já existia (não polui contas sem rastreador).
  const zeraConsumo = consumoRastreado !== undefined && consumoRastreado !== null;
  let estado: EstadoFinanceiro = {
    ...e,
    movimentacoes: e.movimentacoes.map((m) =>
      m.id === movimentacaoId
        ? {
            ...m,
            valorPago: 0,
            status: "pendente" as const,
            ...(zeraConsumo ? { reservaConsumida: 0 } : {}),
          }
        : m,
    ),
  };

  if (reservaParaCreditar) {
    estado = mapReserva(estado, reservaParaCreditar.id, (r) => ({
      ...r,
      saldoAtual: r.saldoAtual + consumo,
    }));
  }

  return { ok: true, estado };
}

/* ======================================================================
 * Configurações financeiras + onboarding — Entrega 2.9 / Etapa A
 *
 * Operações PURAS e imutáveis sobre `config`. NÃO criam movimentações: o saldo de
 * abertura é o ponto de partida dateless de `saldoReal` (calculations.ts §2) — então
 * configurá-lo é setar o campo, nunca lançar uma entrada (que teria data e
 * duplicaria nos relatórios/Pulso). Só mexem em `config`; movimentações, pagamentos,
 * recebimentos e reservas ficam intactos. Regra de ESCRITA estrita: inteiro e
 * não-negativo (a validação de fronteira do schema segue permissiva para não
 * rejeitar estados já persistidos — ver validation.ts).
 * ==================================================================== */

/** Inteiro em centavos, zero ou positivo (rejeita negativo, fração, NaN/Infinity). */
function eInteiroNaoNegativo(valor: Centavos): boolean {
  return Number.isInteger(valor) && valor >= 0;
}

/**
 * Define o saldo de abertura (centavos; zero ou positivo). NÃO cria lançamentos —
 * só atualiza `config.saldoAbertura`, preservando todo o resto do estado.
 */
export function definirSaldoAbertura(
  e: EstadoFinanceiro,
  valor: Centavos,
): ResultadoOperacao {
  if (!eInteiroNaoNegativo(valor)) {
    return erro(
      "VALOR_INVALIDO",
      "O saldo de abertura precisa ser um valor inteiro em centavos, zero ou positivo.",
    );
  }
  return {
    ok: true,
    estado: { ...e, config: { ...e.config, saldoAbertura: valor } },
  };
}

/**
 * Define a margem de segurança (centavos; zero ou positivo). Só atualiza
 * `config.margemSeguranca`; o recálculo de "Livre pra usar"/Pulso é consequência
 * natural (as funções de cálculo leem a config), não acontece aqui.
 */
export function definirMargemSeguranca(
  e: EstadoFinanceiro,
  valor: Centavos,
): ResultadoOperacao {
  if (!eInteiroNaoNegativo(valor)) {
    return erro(
      "VALOR_INVALIDO",
      "A margem de segurança precisa ser um valor inteiro em centavos, zero ou positivo.",
    );
  }
  return {
    ok: true,
    estado: { ...e, config: { ...e.config, margemSeguranca: valor } },
  };
}

export interface DadosOnboarding {
  saldoAbertura: Centavos;
  margemSeguranca: Centavos;
}

/**
 * Conclui o onboarding de forma ATÔMICA: valida saldo e margem (se qualquer um
 * falhar, nada muda) e então grava a config e marca `onboardingConcluido = true`.
 * NÃO cria lançamentos. Saldo e margem podem ser zero. Preserva movimentações e
 * reservas.
 */
export function concluirOnboarding(
  e: EstadoFinanceiro,
  dados: DadosOnboarding,
): ResultadoOperacao {
  if (!eInteiroNaoNegativo(dados.saldoAbertura)) {
    return erro(
      "VALOR_INVALIDO",
      "O saldo de abertura precisa ser um valor inteiro em centavos, zero ou positivo.",
    );
  }
  if (!eInteiroNaoNegativo(dados.margemSeguranca)) {
    return erro(
      "VALOR_INVALIDO",
      "A margem de segurança precisa ser um valor inteiro em centavos, zero ou positivo.",
    );
  }
  return {
    ok: true,
    estado: {
      ...e,
      config: {
        ...e.config,
        saldoAbertura: dados.saldoAbertura,
        margemSeguranca: dados.margemSeguranca,
        onboardingConcluido: true,
      },
    },
  };
}

/* ======================================================================
 * Categorias — gestão (criar / editar / desativar / reativar) — Etapa E
 *
 * Operações puras, validadas e atômicas. `ativa` faz o papel de remoção SUAVE
 * (soft-delete): uma categoria desativada some dos seletores, mas continua
 * existindo para que lançamentos antigos que a referenciam sigam legíveis — nunca
 * se apaga uma categoria, preservando o histórico. `tipo` e `id` são imutáveis.
 * ==================================================================== */

const TIPOS_VALIDOS: readonly MovimentacaoTipo[] = ["entrada", "saida", "retirada"];

/**
 * Forma canônica de um nome de categoria para comparação de duplicidade:
 * sem espaços nas extremidades e sem distinção de caixa (acentos preservados).
 * Fonte ÚNICA da regra — criação e edição comparam pelo mesmo critério.
 */
function nomeCanonico(nome: string): string {
  return nome.trim().toLocaleLowerCase("pt-BR");
}

/**
 * Já existe outra categoria do MESMO tipo com este nome (forma canônica)? Considera
 * ativas e inativas (o histórico também reserva o nome). `idIgnorar` exclui a própria
 * categoria na edição, para permitir salvar o mesmo nome (ou variação de caixa/espaço).
 */
function nomeDuplicadoNoTipo(
  categorias: readonly Categoria[],
  tipo: MovimentacaoTipo,
  nome: string,
  idIgnorar?: string,
): boolean {
  const alvo = nomeCanonico(nome);
  return categorias.some(
    (c) => c.id !== idIgnorar && c.tipo === tipo && nomeCanonico(c.nome) === alvo,
  );
}

function mapCategoria(
  e: EstadoFinanceiro,
  id: string,
  fn: (c: Categoria) => Categoria,
): EstadoFinanceiro {
  const atuais = e.categorias ?? [];
  return { ...e, categorias: atuais.map((c) => (c.id === id ? fn(c) : c)) };
}

/** Cria uma categoria ativa. Valida nome, tipo e unicidade do id. */
export function criarCategoria(
  e: EstadoFinanceiro,
  dados: NovaCategoria,
): ResultadoOperacao {
  const nome = dados.nome.trim();
  if (nome === "") {
    return erro("NOME_INVALIDO", "Dê um nome para a categoria.");
  }
  if (!TIPOS_VALIDOS.includes(dados.tipo)) {
    return erro("CATEGORIA_INVALIDA", "Escolha um tipo válido para a categoria.");
  }
  const atuais = e.categorias ?? [];
  if (atuais.some((c) => c.id === dados.id)) {
    return erro("CATEGORIA_DUPLICADA", "Já existe uma categoria com esse id.");
  }
  if (nomeDuplicadoNoTipo(atuais, dados.tipo, nome)) {
    return erro(
      "CATEGORIA_NOME_DUPLICADO",
      "Já existe uma categoria com esse nome nesse tipo.",
    );
  }
  const nova: Categoria = { id: dados.id, nome, tipo: dados.tipo, ativa: true };
  return { ok: true, estado: { ...e, categorias: [...atuais, nova] } };
}

/** Renomeia uma categoria (tipo e id são imutáveis). */
export function editarCategoria(
  e: EstadoFinanceiro,
  categoriaId: string,
  alteracoes: AlteracoesCategoria,
): ResultadoOperacao {
  const atual = (e.categorias ?? []).find((c) => c.id === categoriaId);
  if (!atual) {
    return erro("CATEGORIA_INEXISTENTE", "Essa categoria não existe.");
  }
  let nome = atual.nome;
  if (alteracoes.nome !== undefined) {
    const n = alteracoes.nome.trim();
    if (n === "") return erro("NOME_INVALIDO", "Dê um nome para a categoria.");
    // Tipo é imutável: compara dentro do tipo da própria categoria, ignorando-a.
    if (nomeDuplicadoNoTipo(e.categorias ?? [], atual.tipo, n, atual.id)) {
      return erro(
        "CATEGORIA_NOME_DUPLICADO",
        "Já existe uma categoria com esse nome nesse tipo.",
      );
    }
    nome = n;
  }
  return { ok: true, estado: mapCategoria(e, categoriaId, (c) => ({ ...c, nome })) };
}

/** Desativa uma categoria (soft-delete): some dos seletores, preserva o histórico. */
export function desativarCategoria(
  e: EstadoFinanceiro,
  categoriaId: string,
): ResultadoOperacao {
  if (!(e.categorias ?? []).some((c) => c.id === categoriaId)) {
    return erro("CATEGORIA_INEXISTENTE", "Essa categoria não existe.");
  }
  return {
    ok: true,
    estado: mapCategoria(e, categoriaId, (c) => ({ ...c, ativa: false })),
  };
}

/** Reativa uma categoria antes desativada. */
export function reativarCategoria(
  e: EstadoFinanceiro,
  categoriaId: string,
): ResultadoOperacao {
  if (!(e.categorias ?? []).some((c) => c.id === categoriaId)) {
    return erro("CATEGORIA_INEXISTENTE", "Essa categoria não existe.");
  }
  return {
    ok: true,
    estado: mapCategoria(e, categoriaId, (c) => ({ ...c, ativa: true })),
  };
}
