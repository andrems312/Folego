/**
 * Mensagens de erro da IMPORTAÇÃO de backup, na voz do sistema (DESIGN.md §11:
 * "erro orienta sem culpar"). Mapeador próprio dos `CodigoErroBackup` de
 * `lerBackup` — não reutiliza mensagens de lançamento/categoria/reserva.
 */
export function mensagemBackup(codigo: string): string {
  switch (codigo) {
    case "JSON_INVALIDO":
      return "Não foi possível ler o arquivo: ele não é um JSON válido.";
    case "FORMATO_INVALIDO":
      return "Este arquivo não parece um backup do Fôlego.";
    case "VERSAO_BACKUP_NAO_SUPORTADA":
      return "Este backup usa um formato de arquivo que esta versão do app ainda não reconhece.";
    case "SCHEMA_NAO_SUPORTADO":
      return "Este backup foi gerado por uma versão não suportada do app.";
    case "ESTADO_INVALIDO":
      return "Os dados deste backup estão inconsistentes e não podem ser restaurados.";
    default:
      return "Não foi possível importar o backup. Confira o arquivo e tente de novo.";
  }
}
