"use client";

import { useMemo, useState } from "react";
import { RecuperacaoDados } from "@/components/financeiro/recuperacao-dados";
import type { Movimentacao } from "@/domain";
import { diaDaSemana, formatarDataLonga } from "@/lib/formato-data";
import { useFinanceiro } from "@/state/estado-financeiro-provider";
import { prepararMovimentacoes, type FiltroTipo } from "@/state/selectors";
import { FiltroTipoMovimentacao } from "./filtro-tipo";
import { FolhaDetalhe } from "./folha-detalhe";
import { FolhaEdicao } from "./folha-edicao";
import { FolhaEstorno } from "./folha-estorno";
import { FolhaExclusao } from "./folha-exclusao";
import { FolhaPagamento } from "./folha-pagamento";
import { FolhaRecebimento } from "./folha-recebimento";
import { LinhaRazao } from "./linha-razao";
import { SemMovimentacoes } from "./sem-movimentacoes";

/**
 * Lista de movimentações (read-only), consumindo exclusivamente o store.
 * Reage ao filtro sem reload; trata carregamento, recuperação, vazio e
 * filtro-sem-resultados.
 */
export function ListaMovimentacoes() {
  const { status, estado, aviso, recomecar } = useFinanceiro();
  const [filtro, setFiltro] = useState<FiltroTipo>("todas");
  const [detalhe, setDetalhe] = useState<Movimentacao | null>(null);
  const [recebendo, setRecebendo] = useState<Movimentacao | null>(null);
  const [pagando, setPagando] = useState<Movimentacao | null>(null);
  const [excluindo, setExcluindo] = useState<Movimentacao | null>(null);
  const [editando, setEditando] = useState<Movimentacao | null>(null);
  const [estornando, setEstornando] = useState<Movimentacao | null>(null);

  const grupos = useMemo(
    () => prepararMovimentacoes(estado.movimentacoes, filtro),
    [estado.movimentacoes, filtro],
  );

  if (status === "carregando") return <EsqueletoLista />;
  if (status === "dados-invalidos") {
    return <RecuperacaoDados aviso={aviso} onRecomecar={recomecar} />;
  }

  const semNenhuma = estado.movimentacoes.length === 0;
  // Gating: só oferece as ações quando o store está pronto (o domínio é a rede
  // de segurança; aqui apenas não apresentamos os botões fora do estado pronto).
  const pronto = status === "pronto";
  const onAbrir = pronto ? setDetalhe : undefined;

  return (
    <div className="space-y-6">
      <FiltroTipoMovimentacao valor={filtro} onChange={setFiltro} />

      {semNenhuma ? (
        <SemMovimentacoes variante="vazio" />
      ) : grupos.length === 0 ? (
        <SemMovimentacoes variante="filtro" />
      ) : (
        <div className="space-y-8">
          {grupos.map((g) => (
            <section key={g.data}>
              <h2 className="mb-1 font-ui text-xs uppercase tracking-[0.1em] text-ink-3">
                <span className="text-ink-2">{diaDaSemana(g.data)}</span>
                {" · "}
                {formatarDataLonga(g.data)}
              </h2>
              <ul className="border-t border-line-2">
                {g.movimentacoes.map((m) => (
                  <LinhaRazao
                    key={m.id}
                    m={m}
                    categorias={estado.categorias}
                    onAbrir={onAbrir}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <FolhaDetalhe
        movimentacao={detalhe}
        onFechar={() => setDetalhe(null)}
        onReceber={(m) => {
          setDetalhe(null);
          setRecebendo(m);
        }}
        onPagar={(m) => {
          setDetalhe(null);
          setPagando(m);
        }}
        onEditar={(m) => {
          setDetalhe(null);
          setEditando(m);
        }}
        onExcluir={(m) => {
          setDetalhe(null);
          setExcluindo(m);
        }}
        onEstornar={(m) => {
          setDetalhe(null);
          setEstornando(m);
        }}
      />
      <FolhaRecebimento
        movimentacao={recebendo}
        onFechar={() => setRecebendo(null)}
      />
      <FolhaPagamento
        movimentacao={pagando}
        onFechar={() => setPagando(null)}
      />
      <FolhaExclusao
        movimentacao={excluindo}
        onFechar={() => setExcluindo(null)}
      />
      <FolhaEstorno
        movimentacao={estornando}
        onFechar={() => setEstornando(null)}
      />
      <FolhaEdicao
        movimentacao={editando}
        onFechar={() => setEditando(null)}
      />
    </div>
  );
}

function EsqueletoLista() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Carregando movimentações"
    >
      <div className="h-9 w-72 max-w-full rounded-sm bg-surface-2" />
      <div className="space-y-4 border-t border-line-2 pt-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className="h-4 w-40 max-w-[55%] rounded-sm bg-surface-2" />
            <div className="h-4 w-24 shrink-0 rounded-sm bg-surface-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
