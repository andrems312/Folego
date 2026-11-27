"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatBRL, formatNumero } from "@/domain";
import { cn } from "@/lib/cn";
import { interpretarMargem, previsaoLivre } from "@/lib/config";
import { mensagemDeErro } from "@/lib/lancamento";
import { useAcoes, useFinanceiro } from "@/state/estado-financeiro-provider";

/**
 * Ajuste da folga de segurança (margem). Mostra ao vivo como ficaria o "Livre pra
 * usar" com o valor digitado (via `previsaoLivre`, que reutiliza os cálculos do
 * domínio) e grava com `acoes.definirMargemSeguranca` — o que recalcula a Visão
 * geral e o Pulso de forma reativa, sem reimplementar fórmula nenhuma aqui.
 */
export function ConfigMargem() {
  const { estado } = useFinanceiro();
  const acoes = useAcoes();
  const toast = useToast();
  const id = useId();

  const margemAtual = estado.config.margemSeguranca;
  const [texto, setTexto] = useState(() => formatNumero(margemAtual));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const interpretado = interpretarMargem(texto);
  const previa = interpretado.ok ? previsaoLivre(estado, interpretado.centavos) : null;
  const alterou = interpretado.ok && interpretado.centavos !== margemAtual;
  // Erro mostrado: o da última gravação OU a validação ao vivo do que está digitado.
  const erroValidacao =
    texto.trim() !== "" && !interpretado.ok ? interpretado.erro : null;
  const erroMostrar = erro ?? erroValidacao;

  function salvar() {
    const r = interpretarMargem(texto);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setErro(null);
    setSalvando(true);
    const resultado = acoes.definirMargemSeguranca(r.centavos);
    setSalvando(false);
    if (resultado.ok) {
      toast("Folga de segurança atualizada.");
    } else {
      setErro(mensagemDeErro(resultado.codigo));
    }
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-4">
      <div>
        <h2 id={`${id}-titulo`} className="font-display text-xl text-ink">
          Folga de segurança
        </h2>
        <p className="mt-1 max-w-reading font-text text-sm text-ink-2">
          Uma reserva mínima que o app mantém de lado pra emergências. Ela sai do
          “Livre pra usar”, mas continua sendo sua. Pode ser zero.
        </p>
      </div>

      <div className="max-w-xs">
        <label htmlFor={id} className="mb-1 block font-ui text-sm text-ink-2">
          Valor da folga
        </label>
        <div
          className={cn(
            "flex items-center gap-2 rounded-sm border bg-surface-2 px-3 focus-within:ring-2 focus-within:ring-focus",
            erroMostrar ? "border-risk" : "border-line-2",
          )}
        >
          <span className="font-text text-ink-3">R$</span>
          <input
            id={id}
            inputMode="decimal"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              if (erro) setErro(null);
            }}
            placeholder="0,00"
            aria-invalid={erroMostrar ? true : undefined}
            aria-describedby={erroMostrar ? `${id}-erro` : undefined}
            className="w-full bg-transparent py-2 font-text tabular text-ink focus-visible:outline-none"
          />
        </div>
        {erroMostrar && (
          <p id={`${id}-erro`} role="alert" className="mt-1 font-ui text-xs text-risk">
            {erroMostrar}
          </p>
        )}
      </div>

      {previa !== null && (
        <p className="font-ui text-sm text-ink-2" aria-live="polite">
          Com essa folga, o <span className="text-ink">Livre pra usar</span> fica{" "}
          <span className="tabular font-medium text-ink">{formatBRL(previa)}</span>.
        </p>
      )}

      <div>
        <Button type="button" onClick={salvar} disabled={salvando || !alterou}>
          Salvar folga
        </Button>
      </div>
    </section>
  );
}
