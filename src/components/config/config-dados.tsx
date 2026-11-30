"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { baixarTexto, nomeArquivoBackup } from "@/lib/download";
import { serializarBackup } from "@/state/backup";
import { useFinanceiro } from "@/state/estado-financeiro-provider";

/**
 * Seção "Seus dados": exportar backup e recomeçar do zero.
 *
 * Como tudo fica só neste navegador, o backup é a rede de segurança do usuário —
 * um arquivo local com todo o estado atual (contrato da 3.0-B). Recomeçar é a ação
 * destrutiva, CONFIRMADA e não-silenciosa (DESIGN.md §11). Nenhum dado sai do
 * dispositivo e nada é apagado sem confirmação.
 */
export function ConfigDados() {
  const { estado, recomecar } = useFinanceiro();
  const toast = useToast();
  const [confirmando, setConfirmando] = useState(false);
  const id = useId();

  function exportarBackup() {
    try {
      const agora = new Date();
      const conteudo = serializarBackup(estado, agora.toISOString());
      baixarTexto(conteudo, nomeArquivoBackup(agora));
      toast("Backup exportado.");
    } catch {
      // Não afirma sucesso se a geração/download falhar.
      toast("Não foi possível exportar o backup. Tente de novo.");
    }
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-6">
      <div>
        <h2 id={`${id}-titulo`} className="font-display text-xl text-ink">
          Seus dados
        </h2>
        <p className="mt-1 max-w-reading font-text text-sm text-ink-2">
          Tudo o que você registra fica guardado só neste navegador. Exporte um
          backup de vez em quando para não depender de um só dispositivo.
        </p>
      </div>

      <div className="space-y-2">
        <Button variante="secondary" type="button" onClick={exportarBackup}>
          Exportar backup
        </Button>
        <p className="max-w-reading font-ui text-xs text-ink-3">
          Baixa um arquivo com todos os seus dados, só para você. Como ele contém
          suas informações financeiras, guarde em um lugar seguro e não compartilhe.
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
