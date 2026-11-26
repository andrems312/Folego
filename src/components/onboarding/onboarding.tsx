"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatBRL } from "@/domain";
import { cn } from "@/lib/cn";
import { mensagemDeErro } from "@/lib/lancamento";
import { interpretarValoresOnboarding } from "@/lib/onboarding";
import { useAcoes, useFinanceiro } from "@/state/estado-financeiro-provider";

/**
 * Onboarding de primeiro uso (Entrega 2.9 / Etapa C). Fluxo curto, sem jargão:
 * boas-vindas → "quanto você tem hoje?" (+ margem opcional) → confirmar. Ao
 * concluir, chama `acoes.concluirOnboarding` (operação atômica da Etapa A), que
 * grava a config e marca `onboardingConcluido = true` — o gate então leva à Home
 * já com os números reais. NÃO cria lançamentos artificiais.
 */
type Passo = "boas-vindas" | "valores" | "confirmar";

export function Onboarding() {
  const acoes = useAcoes();
  const { status } = useFinanceiro();
  const toast = useToast();

  const [passo, setPasso] = useState<Passo>("boas-vindas");
  const [saldoTexto, setSaldoTexto] = useState("");
  const [margemTexto, setMargemTexto] = useState("");
  const [erro, setErro] = useState<{ campo: "saldo" | "margem"; texto: string } | null>(
    null,
  );
  const [enviando, setEnviando] = useState(false);

  const pronto = status === "pronto";

  function irParaConfirmar() {
    const r = interpretarValoresOnboarding(saldoTexto, margemTexto);
    if (!r.ok) {
      setErro({ campo: r.campo, texto: r.erro });
      return;
    }
    setErro(null);
    setPasso("confirmar");
  }

  function concluir() {
    if (enviando) return;
    const r = interpretarValoresOnboarding(saldoTexto, margemTexto);
    if (!r.ok) {
      setErro({ campo: r.campo, texto: r.erro });
      setPasso("valores");
      return;
    }
    setEnviando(true);
    const resultado = acoes.concluirOnboarding({
      saldoAbertura: r.saldoAbertura,
      margemSeguranca: r.margemSeguranca,
    });
    if (resultado.ok) {
      toast("Tudo pronto! Bem-vindo ao Fôlego.");
      // O gate desmonta este componente ao ver onboardingConcluido = true.
      return;
    }
    setEnviando(false);
    setErro({ campo: "saldo", texto: mensagemDeErro(resultado.codigo) });
    setPasso("valores");
  }

  // Pré-visualização dos valores no passo de confirmação.
  const previa = interpretarValoresOnboarding(saldoTexto, margemTexto);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-reading flex-col justify-center px-4 py-10">
      <div className="mb-8">
        <p className="font-display text-2xl font-semibold tracking-tight text-ink">
          Fôlego
        </p>
      </div>

      {passo === "boas-vindas" && (
        <section className="space-y-5">
          <h1 className="font-display text-3xl text-ink sm:text-4xl">
            Vamos partir dos seus números.
          </h1>
          <p className="max-w-reading font-text text-lg text-ink-2">
            O Fôlego mostra quanto você pode usar sem apertar o caixa. Para começar,
            precisamos saber quanto você tem hoje — nada de dados de exemplo.
          </p>
          <div className="pt-2">
            <Button type="button" onClick={() => setPasso("valores")}>
              Começar
            </Button>
          </div>
        </section>
      )}

      {passo === "valores" && (
        <section className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-2xl text-ink sm:text-3xl">
              Quanto você tem hoje no caixa?
            </h1>
            <p className="max-w-reading font-text text-ink-2">
              O dinheiro que já é seu agora — na conta, na carteira, no caixa. Pode
              ser zero; dá pra ajustar depois.
            </p>
          </div>

          <CampoDinheiro
            rotulo="Dinheiro no caixa hoje"
            valor={saldoTexto}
            onChange={(v) => {
              setSaldoTexto(v);
              if (erro?.campo === "saldo") setErro(null);
            }}
            erro={erro?.campo === "saldo" ? erro.texto : null}
            autoFocus
          />

          <div className="space-y-2 border-t border-line pt-5">
            <CampoDinheiro
              rotulo="Folga de segurança (opcional)"
              valor={margemTexto}
              onChange={(v) => {
                setMargemTexto(v);
                if (erro?.campo === "margem") setErro(null);
              }}
              erro={erro?.campo === "margem" ? erro.texto : null}
            />
            <p className="font-ui text-xs text-ink-3">
              Uma reserva mínima que o app mantém de lado pra emergências. Pode
              deixar pra depois.
            </p>
          </div>

          <div className="flex justify-between gap-2 pt-2">
            <Button variante="secondary" type="button" onClick={() => setPasso("boas-vindas")}>
              Voltar
            </Button>
            <Button type="button" onClick={irParaConfirmar}>
              Continuar
            </Button>
          </div>
        </section>
      )}

      {passo === "confirmar" && previa.ok && (
        <section className="space-y-6">
          <h1 className="font-display text-2xl text-ink sm:text-3xl">Tudo certo?</h1>

          <dl className="max-w-reading space-y-3 border-t border-line pt-4">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="font-ui text-sm text-ink-2">Dinheiro no caixa hoje</dt>
              <dd className="tabular font-text text-lg text-ink">
                {formatBRL(previa.saldoAbertura)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="font-ui text-sm text-ink-2">Folga de segurança</dt>
              <dd className="tabular font-text text-ink-2">
                {formatBRL(previa.margemSeguranca)}
              </dd>
            </div>
          </dl>

          <p className="max-w-reading font-ui text-xs text-ink-3">
            Isso só define seu ponto de partida — não cria nenhum lançamento. Você
            registra suas entradas e contas depois, quando quiser.
          </p>

          <div className="flex justify-between gap-2 pt-2">
            <Button
              variante="secondary"
              type="button"
              onClick={() => setPasso("valores")}
            >
              Voltar
            </Button>
            <Button type="button" onClick={concluir} disabled={!pronto || enviando}>
              Concluir
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}

function CampoDinheiro({
  rotulo,
  valor,
  onChange,
  erro,
  autoFocus,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  erro: string | null;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-ui text-sm text-ink-2">
        {rotulo}
      </label>
      <div
        className={cn(
          "flex items-center gap-2 rounded-sm border bg-surface-2 px-3 focus-within:ring-2 focus-within:ring-focus",
          erro ? "border-risk" : "border-line-2",
        )}
      >
        <span className="font-text text-ink-3">R$</span>
        <input
          id={id}
          inputMode="decimal"
          value={valor}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0,00"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-erro` : undefined}
          className="w-full bg-transparent py-2 font-text tabular text-ink focus-visible:outline-none"
        />
      </div>
      {erro && (
        <p id={`${id}-erro`} role="alert" className="mt-1 font-ui text-xs text-risk">
          {erro}
        </p>
      )}
    </div>
  );
}
