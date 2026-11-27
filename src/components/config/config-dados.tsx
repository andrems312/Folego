"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useFinanceiro } from "@/state/estado-financeiro-provider";

/**
 * Seção "Seus dados": recomeçar do zero, de forma CONFIRMADA e não-silenciosa
 * (DESIGN.md §11 — erro/ação destrutiva orienta e pede confirmação). Usa o
 * `recomecar` do provider, que zera para o estado inicial vazio (onboarding
 * pendente) — o gate então reabre o onboarding. Nenhum dado é apagado sem o
 * usuário confirmar nesta folha.
 */
export function ConfigDados() {
  const { recomecar } = useFinanceiro();
  const [confirmando, setConfirmando] = useState(false);
  const id = useId();

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-4">
      <div>
        <h2 id={`${id}-titulo`} className="font-display text-xl text-ink">
          Seus dados
        </h2>
        <p className="mt-1 max-w-reading font-text text-sm text-ink-2">
          Tudo o que você registra fica guardado só neste navegador. Se quiser
          começar de novo — por exemplo, para limpar um exemplo —, você pode
          recomeçar do zero.
        </p>
      </div>

      <Button variante="danger" type="button" onClick={() => setConfirmando(true)}>
        Recomeçar do zero
      </Button>

      <Sheet
        aberto={confirmando}
        onFechar={() => setConfirmando(false)}
        titulo="Recomeçar do zero"
      >
        <div className="space-y-5">
          <p className="font-text text-sm text-ink-2">
            Isso apaga tudo que está guardado neste navegador — movimentações,
            reservas e configurações — e recomeça do zero, com o passo inicial. Essa
            ação não pode ser desfeita.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              variante="secondary"
              type="button"
              onClick={() => setConfirmando(false)}
            >
              Cancelar
            </Button>
            <Button variante="danger" type="button" onClick={() => recomecar()}>
              Apagar e recomeçar
            </Button>
          </div>
        </div>
      </Sheet>
    </section>
  );
}
