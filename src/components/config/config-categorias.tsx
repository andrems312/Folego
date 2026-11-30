"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { mensagemCategoria } from "@/lib/mensagem-categoria";
import { useAcoes, useFinanceiro } from "@/state/estado-financeiro-provider";
import type { Categoria, MovimentacaoTipo } from "@/domain";

/**
 * Gerenciamento de categorias (Entrega 2.9 / F4-B2). Consome EXCLUSIVAMENTE as
 * ações da store (`criar/editar/desativar/reativar`) — a regra (nome vazio, nome
 * duplicado por tipo, id/tipo imutáveis, soft-delete) vive no domínio. A UI não
 * recalcula nada: lê `estado.categorias`, agrupa por tipo e apresenta. Estilo de
 * livro-caixa (filetes, sem cards), coerente com as demais seções de Config.
 */

const TIPOS: {
  valor: MovimentacaoTipo;
  rotulo: string;
  plural: string;
  singular: string;
}[] = [
  { valor: "entrada", rotulo: "Entrada", plural: "Entradas", singular: "entrada" },
  { valor: "saida", rotulo: "Saída", plural: "Saídas", singular: "saída" },
  { valor: "retirada", rotulo: "Retirada", plural: "Retiradas", singular: "retirada" },
];

const campoClasse =
  "w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 font-ui text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

export function ConfigCategorias() {
  const { estado } = useFinanceiro();
  const categorias = estado.categorias ?? [];

  return (
    <section aria-labelledby="config-categorias-titulo" className="space-y-6">
      <div>
        <h2
          id="config-categorias-titulo"
          className="font-display text-xl text-ink"
        >
          Categorias
        </h2>
        <p className="mt-1 max-w-reading font-text text-sm text-ink-2">
          Organize seus lançamentos. Categorias inativas somem dos formulários,
          mas continuam identificando o seu histórico.
        </p>
      </div>

      <FormularioNovaCategoria />

      <div className="space-y-8">
        {TIPOS.map((t) => (
          <GrupoTipo
            key={t.valor}
            tipo={t.valor}
            titulo={t.plural}
            singular={t.singular}
            categorias={categorias}
          />
        ))}
      </div>
    </section>
  );
}

function FormularioNovaCategoria() {
  const acoes = useAcoes();
  const toast = useToast();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<MovimentacaoTipo>("saida");
  const [erro, setErro] = useState<string | null>(null);
  const erroId = useId();

  const nomeVazio = nome.trim() === "";

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (nomeVazio) {
      setErro(mensagemCategoria("NOME_INVALIDO"));
      return;
    }
    const r = acoes.criarCategoria({ nome: nome.trim(), tipo });
    if (r.ok) {
      toast("Categoria criada.");
      setNome("");
      setErro(null);
    } else {
      setErro(mensagemCategoria(r.codigo));
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-sm border border-line bg-surface p-4"
      noValidate
    >
      <p className="font-ui text-sm font-medium text-ink">Nova categoria</p>

      <div>
        <label
          htmlFor="nova-categoria-nome"
          className="mb-1 block font-ui text-sm text-ink-2"
        >
          Nome
        </label>
        <input
          id="nova-categoria-nome"
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (erro) setErro(null);
          }}
          placeholder="Ex.: Mão de obra"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? erroId : undefined}
          className={cn(campoClasse, erro && "border-risk")}
        />
      </div>

      <SegmentedTipo valor={tipo} onChange={setTipo} />

      {erro && (
        <p id={erroId} role="alert" className="font-ui text-xs text-risk">
          {erro}
        </p>
      )}

      <div>
        <Button type="submit" disabled={nomeVazio}>
          Adicionar
        </Button>
      </div>
    </form>
  );
}

function SegmentedTipo({
  valor,
  onChange,
}: {
  valor: MovimentacaoTipo;
  onChange: (v: MovimentacaoTipo) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-ui text-sm text-ink-2">Tipo</legend>
      <div
        role="group"
        className="inline-flex flex-wrap gap-1 rounded-sm border border-line p-1"
      >
        {TIPOS.map((o) => {
          const ativo = o.valor === valor;
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={ativo}
              onClick={() => onChange(o.valor)}
              className={cn(
                "rounded-sm px-3 py-1.5 font-ui text-sm transition-colors",
                ativo
                  ? "bg-ink text-ink-inverse"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink",
              )}
            >
              {o.rotulo}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function GrupoTipo({
  tipo,
  titulo,
  singular,
  categorias,
}: {
  tipo: MovimentacaoTipo;
  titulo: string;
  singular: string;
  categorias: readonly Categoria[];
}) {
  const tituloId = useId();
  const doTipo = categorias.filter((c) => c.tipo === tipo);
  const ativas = doTipo.filter((c) => c.ativa);
  const inativas = doTipo.filter((c) => !c.ativa);

  return (
    <section aria-labelledby={tituloId} className="space-y-2">
      <h3
        id={tituloId}
        className="font-ui text-xs uppercase tracking-[0.1em] text-ink-3"
      >
        {titulo}
      </h3>

      {ativas.length === 0 ? (
        <p className="font-text text-sm text-ink-3">
          Nenhuma categoria de {singular} ativa. Crie uma no formulário acima.
        </p>
      ) : (
        <ul className="border-t border-line-2">
          {ativas.map((c) => (
            <LinhaCategoria key={c.id} categoria={c} />
          ))}
        </ul>
      )}

      {inativas.length > 0 && (
        <details className="group pt-1">
          <summary className="cursor-pointer font-ui text-xs text-forecast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            Mostrar inativas ({inativas.length})
          </summary>
          <ul className="mt-1 border-t border-line-2">
            {inativas.map((c) => (
              <LinhaCategoriaInativa key={c.id} categoria={c} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function LinhaCategoria({ categoria }: { categoria: Categoria }) {
  const acoes = useAcoes();
  const toast = useToast();
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(categoria.nome);
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const erroId = useId();

  useEffect(() => {
    if (editando) inputRef.current?.focus();
  }, [editando]);

  function iniciar() {
    setNome(categoria.nome);
    setErro(null);
    setEditando(true);
  }

  function cancelar() {
    setEditando(false);
    setErro(null);
  }

  function salvar() {
    const n = nome.trim();
    if (n === "") {
      setErro(mensagemCategoria("NOME_INVALIDO"));
      return;
    }
    const r = acoes.editarCategoria(categoria.id, { nome: n });
    if (r.ok) {
      toast("Categoria renomeada.");
      setEditando(false);
      setErro(null);
    } else {
      setErro(mensagemCategoria(r.codigo));
    }
  }

  function desativar() {
    const r = acoes.desativarCategoria(categoria.id);
    toast(r.ok ? "Categoria desativada." : mensagemCategoria(r.codigo));
  }

  if (editando) {
    return (
      <li className="border-b border-line py-2 last:border-b-0">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              if (erro) setErro(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                salvar();
              } else if (e.key === "Escape") {
                cancelar();
              }
            }}
            aria-label={`Novo nome para ${categoria.nome}`}
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? erroId : undefined}
            className={cn(campoClasse, "min-w-0 flex-1", erro && "border-risk")}
          />
          <Button tamanho="sm" type="button" onClick={salvar}>
            Salvar
          </Button>
          <Button
            tamanho="sm"
            variante="secondary"
            type="button"
            onClick={cancelar}
          >
            Cancelar
          </Button>
        </div>
        {erro && (
          <p id={erroId} role="alert" className="mt-1 font-ui text-xs text-risk">
            {erro}
          </p>
        )}
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-b-0">
      <span className="min-w-0 truncate font-ui text-sm text-ink">
        {categoria.nome}
      </span>
      <span className="flex shrink-0 gap-1">
        <Button
          tamanho="sm"
          variante="ghost"
          type="button"
          onClick={iniciar}
          aria-label={`Renomear ${categoria.nome}`}
        >
          Renomear
        </Button>
        <Button
          tamanho="sm"
          variante="ghost"
          type="button"
          onClick={desativar}
          aria-label={`Desativar ${categoria.nome}`}
        >
          Desativar
        </Button>
      </span>
    </li>
  );
}

function LinhaCategoriaInativa({ categoria }: { categoria: Categoria }) {
  const acoes = useAcoes();
  const toast = useToast();

  function reativar() {
    const r = acoes.reativarCategoria(categoria.id);
    toast(r.ok ? "Categoria reativada." : mensagemCategoria(r.codigo));
  }

  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-b-0">
      <span className="min-w-0 truncate font-ui text-sm text-ink-3">
        {categoria.nome} <span className="text-ink-3">· inativa</span>
      </span>
      <Button
        tamanho="sm"
        variante="ghost"
        type="button"
        onClick={reativar}
        aria-label={`Reativar ${categoria.nome}`}
      >
        Reativar
      </Button>
    </li>
  );
}
