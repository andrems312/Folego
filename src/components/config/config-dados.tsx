"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import type { EstadoFinanceiro } from "@/domain";
import { baixarTexto, nomeArquivoBackup } from "@/lib/download";
import { mensagemBackup } from "@/lib/mensagem-backup";
import { lerBackup, serializarBackup } from "@/state/backup";
import { useFinanceiro } from "@/state/estado-financeiro-provider";
import { VERSAO_ESTADO } from "@/state/migracoes";

/**
 * Seção "Seus dados": backup (exportar/importar) e recomeçar do zero.
 *
 * Como tudo fica só neste navegador, o backup é a rede de segurança do usuário.
 * Exportar e importar são ações SEGURAS (contorno `secondary`); recomeçar é a ação
 * DESTRUTIVA, confirmada e separada (DESIGN.md §11). A importação é substituição
 * INTEGRAL, nunca mesclagem, e só ocorre após prévia + confirmação explícita.
 * Nenhum dado sai do dispositivo.
 */

/** Dados da prévia de importação (resultado validado de `lerBackup`). */
interface PreviaBackup {
  estado: EstadoFinanceiro;
  exportadoEm: string;
  schemaOriginal: number;
}

function formatarDataExportacao(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(d);
}

export function ConfigDados() {
  const { estado, recomecar, restaurar } = useFinanceiro();
  const toast = useToast();
  const [confirmando, setConfirmando] = useState(false);
  const [erroImportar, setErroImportar] = useState<string | null>(null);
  const [previa, setPrevia] = useState<PreviaBackup | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  function exportarBackup() {
    try {
      const agora = new Date();
      const conteudo = serializarBackup(estado, agora.toISOString());
      baixarTexto(conteudo, nomeArquivoBackup(agora));
      toast("Backup exportado.");
    } catch {
      toast("Não foi possível exportar o backup. Tente de novo.");
    }
  }

  function aoSelecionarArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    // Permite reescolher o MESMO arquivo depois (o onChange só dispara se mudar).
    e.target.value = "";
    if (!arquivo) return;
    setErroImportar(null);

    const reader = new FileReader();
    reader.onerror = () =>
      setErroImportar("Não foi possível ler o arquivo. Tente de novo.");
    reader.onload = () => {
      const texto = typeof reader.result === "string" ? reader.result : "";
      const r = lerBackup(texto);
      if (!r.ok) {
        setErroImportar(mensagemBackup(r.codigo));
        return;
      }
      setPrevia({
        estado: r.estado,
        exportadoEm: r.exportadoEm,
        schemaOriginal: r.schemaOriginal,
      });
    };
    reader.readAsText(arquivo);
  }

  function confirmarRestauracao() {
    if (!previa || restaurando) return; // evita cliques duplicados
    setRestaurando(true);
    try {
      const { persistido } = restaurar(previa.estado);
      toast(
        persistido
          ? "Backup restaurado e salvo neste navegador."
          : "Dados restaurados, mas não foi possível salvar: valem só nesta sessão.",
      );
    } catch {
      setErroImportar("Não foi possível restaurar o backup. Tente de novo.");
    } finally {
      setRestaurando(false);
      setPrevia(null);
    }
  }

  const migrou = previa != null && previa.schemaOriginal < VERSAO_ESTADO;

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-6">
      <div>
        <h2 id={`${id}-titulo`} className="font-display text-xl text-ink">
          Seus dados
        </h2>
        <p className="mt-1 max-w-reading font-text text-sm text-ink-2">
          Tudo o que você registra fica guardado só neste navegador. Exporte um
          backup de vez em quando e importe quando precisar — sem depender de um só
          dispositivo.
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

      <div className="space-y-2">
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={aoSelecionarArquivo}
        />
        <Button
          variante="secondary"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          Importar backup
        </Button>
        <p className="max-w-reading font-ui text-xs text-ink-3">
          Restaura os dados de um arquivo de backup. Ele é lido só aqui no seu
          navegador. Você verá uma prévia antes de confirmar.
        </p>
        {erroImportar && (
          <p role="alert" className="max-w-reading font-ui text-sm text-risk">
            {erroImportar}
          </p>
        )}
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

      <Sheet
        aberto={previa != null}
        onFechar={() => {
          if (!restaurando) setPrevia(null);
        }}
        titulo="Restaurar backup"
      >
        {previa && (
          <div className="space-y-5">
            <dl className="space-y-2 border-y border-line py-3 font-ui text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">Exportado em</dt>
                <dd className="text-right text-ink">
                  {formatarDataExportacao(previa.exportadoEm)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">Movimentações</dt>
                <dd className="tabular text-ink">
                  {previa.estado.movimentacoes.length}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">Reservas</dt>
                <dd className="tabular text-ink">{previa.estado.reservas.length}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">Categorias</dt>
                <dd className="tabular text-ink">
                  {previa.estado.categorias?.length ?? 0}
                </dd>
              </div>
            </dl>

            {migrou && (
              <p className="font-ui text-xs text-ink-2">
                Este backup foi criado numa versão anterior do app. Os dados serão
                atualizados para o formato atual durante a restauração.
              </p>
            )}

            <p role="alert" className="font-text text-sm text-ink-2">
              A restauração substituirá todos os dados financeiros atuais pelos dados
              deste arquivo. Essa operação não pode ser desfeita.
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                variante="secondary"
                type="button"
                onClick={() => setPrevia(null)}
                disabled={restaurando}
              >
                Cancelar
              </Button>
              <Button
                variante="danger"
                type="button"
                onClick={confirmarRestauracao}
                disabled={restaurando}
              >
                Substituir meus dados
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </section>
  );
}
