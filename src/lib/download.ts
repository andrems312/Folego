/**
 * Utilitário de download local no navegador (sem servidor). Usado pela exportação
 * de backup (Entrega 3.0-C). `nomeArquivoBackup` é puro (testável); `baixarTexto`
 * toca o DOM/Blob e libera a URL temporária após o download iniciar.
 */

/** Nome amigável e previsível do backup: `folego-backup-AAAA-MM-DD.json` (data local). */
export function nomeArquivoBackup(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `folego-backup-${ano}-${mes}-${dia}.json`;
}

/**
 * Dispara o download de um texto como arquivo no próprio navegador. A URL temporária
 * (`createObjectURL`) é revogada apenas no próximo tick — depois de o clique ter
 * iniciado o download —, nunca antes. Lança se Blob/URL não estiverem disponíveis.
 */
export function baixarTexto(
  conteudo: string,
  nomeArquivo: string,
  mime = "application/json",
): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: mime }));
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Não revogar antes do download iniciar: adia para o próximo tick.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
