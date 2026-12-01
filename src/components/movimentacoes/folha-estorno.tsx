"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { formatBRL, resolverNomeCategoria, valorPago } from "@/domain";
import type { Movimentacao } from "@/domain";
import { formatarDataLonga } from "@/lib/formato-data";
import {
  criarGuardaEnvio,
  mensagemDeErro,
  type GuardaEnvio,
} from "@/lib/lancamento";
import { useAcoes, useFinanceiro } from "@/state/estado-financeiro-provider";

/**
 * Folha de confirmação do ESTORNO (desfazer pagamento/recebimento — Entrega 3.1).
 *
 * Consome EXCLUSIVAMENTE `acoes.estornar` — a regra (o que pode ou não ser desfeito,
 * e quanto volta à reserva) vive no domínio. Reusa Sheet, Toast, Button e a guarda
 * anti-duplo-envio. Para o caso LEGADO (conta vinculada paga sem rastreador), não
 * oferece ação destrutiva: mostra apenas a explicação aprovada e um "Fechar". O
 * bloqueio do domínio (`RESERVA_NAO_RASTREAVEL`) continua sendo a defesa final.
 */

function ehEntrada(m: Movimentacao): boolean {
  return m.tipo === "entrada";
}

/** Conta/retirada vinculada e paga, sem rastreador de consumo da reserva (histórico legado). */
function ehLegadoVinculado(m: Movimentacao): boolean {
  const ehConta = m.tipo === "saida" || m.tipo === "retirada";
  return (
    ehConta &&
    m.reservaId != null &&
    (m.reservaConsumida === undefined || m.reservaConsumida === null)
  );
}

function tituloEstorno(m: Movimentacao): string {
  if (ehLegadoVinculado(m)) return "Não dá para desfazer automaticamente";
  return ehEntrada(m) ? "Desfazer recebimento" : "Desfazer pagamento";
}

export function FolhaEstorno({
  movimentacao,
  onFechar,
}: {
  movimentacao: Movimentacao | null;
  onFechar: () => void;
}) {
  return (
    <Sheet
      aberto={movimentacao != null}
      onFechar={onFechar}
      titulo={movimentacao ? tituloEstorno(movimentacao) : ""}
    >
      {movimentacao &&
        (ehLegadoVinculado(movimentacao) ? (
          <ExplicacaoLegado movimentacao={movimentacao} onFechar={onFechar} />
        ) : (
          <ConfirmacaoEstorno movimentacao={movimentacao} onSucesso={onFechar} />
        ))}
    </Sheet>
  );
}

/** Caso legado: só explica e fecha — nunca executa estorno nem promete correção automática. */
function ExplicacaoLegado({
  movimentacao,
  onFechar,
}: {
  movimentacao: Movimentacao;
  onFechar: () => void;
}) {
  const { estado } = useFinanceiro();
  const reserva = estado.reservas.find((r) => r.id === movimentacao.reservaId);

  return (
    <div className="space-y-5">
      <p className="font-text text-sm text-ink-2">
        Esse pagamento foi registrado numa versão anterior do app, e não guardamos
        quanto saiu da reserva
        {reserva ? (
          <>
            {" "}
            <strong className="text-ink">{reserva.nome}</strong>
          </>
        ) : null}
        . Para não deixar sua reserva com um valor errado, o desfazer automático não
        está disponível aqui.
      </p>
      <p className="font-text text-sm text-ink-2">
        Se precisar corrigir, ajuste a reserva manualmente em Reservas e recrie o
        lançamento.
      </p>
      <div className="flex justify-end pt-1">
        <Button variante="secondary" type="button" onClick={onFechar}>
          Fechar
        </Button>
      </div>
    </div>
  );
}

function ConfirmacaoEstorno({
  movimentacao,
  onSucesso,
}: {
  movimentacao: Movimentacao;
  onSucesso: () => void;
}) {
  const acoes = useAcoes();
  const toast = useToast();
  const { estado } = useFinanceiro();
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const guardaRef = useRef<GuardaEnvio | null>(null);
  if (!guardaRef.current) guardaRef.current = criarGuardaEnvio();

  const entrada = ehEntrada(movimentacao);
  const reserva = movimentacao.reservaId
    ? estado.reservas.find((r) => r.id === movimentacao.reservaId)
    : undefined;
  const consumo = movimentacao.reservaConsumida ?? 0;
  const devolveReserva = !entrada && reserva != null && consumo > 0;
  // Valor que deixará de compor o saldo real: recebido (entrada) ou efetivamente pago.
  const valorAfetado = entrada ? movimentacao.valor : valorPago(movimentacao);

  function confirmar() {
    if (guardaRef.current!.emAndamento()) return;
    setErro(null);
    setEnviando(true);
    const resultado = guardaRef.current!.tentar(() => {
      const r = acoes.estornar(movimentacao.id);
      if (r.ok) {
        toast(entrada ? "Recebimento desfeito." : "Pagamento desfeito.");
        onSucesso();
        return true;
      }
      // Mostra a mensagem REAL do domínio (não esconde RESERVA_NAO_RASTREAVEL/VINCULO_INVALIDO).
      setErro(mensagemDeErro(r.codigo));
      return false;
    });
    // Em erro, libera a guarda e o botão; a folha segue aberta (estado intacto pela
    // atomicidade do store). Em sucesso, a folha fecha/desmonta.
    if (resultado === "erro") setEnviando(false);
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="font-ui text-ink">
          {movimentacao.descricao ?? (entrada ? "Entrada" : "Conta")}
        </p>
        <p className="font-ui text-xs text-ink-3">
          <span className="text-ink-2">
            {resolverNomeCategoria(estado.categorias, movimentacao.categoriaId)}
          </span>
          {" · "}
          {formatarDataLonga(movimentacao.data)}
        </p>
      </div>

      <div className="flex items-baseline justify-between border-y border-line py-3">
        <span className="font-ui text-sm text-ink-2">
          {entrada ? "Valor recebido" : "Valor pago"}
        </span>
        <span className="tabular font-text text-lg text-ink">
          {entrada ? "+" : "−"} {formatBRL(valorAfetado)}
        </span>
      </div>

      <p className="font-text text-sm text-ink-2">
        {entrada
          ? "Isto marca a entrada como ainda não recebida. O valor sai do seu saldo e volta para “previsto”."
          : "Isto marca a conta como não paga de novo. O valor volta para o seu saldo e a conta volta para “a pagar”."}
        {devolveReserva ? (
          <>
            {" "}
            E os {formatBRL(consumo)} que saíram da reserva{" "}
            <strong className="text-ink">{reserva!.nome}</strong> voltam para ela.
          </>
        ) : null}
      </p>

      {erro && (
        <p role="alert" className="font-ui text-sm text-risk">
          {erro}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button
          variante="secondary"
          type="button"
          onClick={onSucesso}
          disabled={enviando}
        >
          Cancelar
        </Button>
        <Button
          variante="danger"
          type="button"
          onClick={confirmar}
          disabled={enviando}
        >
          {entrada ? "Desfazer recebimento" : "Desfazer pagamento"}
        </Button>
      </div>
    </div>
  );
}
