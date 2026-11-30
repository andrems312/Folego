"use client";

import { RecuperacaoDados } from "@/components/financeiro/recuperacao-dados";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useFinanceiro } from "@/state/estado-financeiro-provider";
import { ConfigCategorias } from "./config-categorias";
import { ConfigDados } from "./config-dados";
import { ConfigMargem } from "./config-margem";

/**
 * Tela de Configurações. Reúne folga de segurança, gerenciamento de categorias,
 * aparência e dados, consumindo o store. Trata carregamento e recuperação no mesmo
 * padrão das demais áreas.
 */
export function TelaConfig() {
  const { status, aviso, recomecar } = useFinanceiro();

  if (status === "carregando") return <EsqueletoConfig />;
  if (status === "dados-invalidos") {
    return <RecuperacaoDados aviso={aviso} onRecomecar={recomecar} />;
  }

  return (
    <div className="max-w-reading space-y-12">
      <ConfigMargem />

      <ConfigCategorias />

      <section aria-labelledby="config-aparencia" className="space-y-3">
        <h2 id="config-aparencia" className="font-display text-xl text-ink">
          Aparência
        </h2>
        <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
          <p className="font-ui text-sm text-ink-2">Tema claro ou escuro</p>
          <ThemeToggle />
        </div>
      </section>

      <ConfigDados />
    </div>
  );
}

function EsqueletoConfig() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando as configurações"
      className="max-w-reading space-y-8"
    >
      <div className="h-6 w-48 rounded-sm bg-surface-2" />
      <div className="h-10 w-64 max-w-full rounded-sm bg-surface-2" />
      <div className="h-4 w-40 rounded-sm bg-surface-2" />
    </div>
  );
}
