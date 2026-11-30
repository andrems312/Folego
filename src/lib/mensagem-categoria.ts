/**
 * Mensagens de erro das operações de CATEGORIA, na voz do sistema (DESIGN.md §11:
 * "erro orienta sem culpar"). Mapeador PRÓPRIO — não reutiliza `mensagemDeErro`
 * (de lançamentos/reservas), para não misturar contextos. A regra vive no domínio;
 * aqui só a apresentação do código retornado por `criar/editar/desativar/reativar`.
 */
export function mensagemCategoria(codigo: string): string {
  switch (codigo) {
    case "NOME_INVALIDO":
      return "Dê um nome para a categoria.";
    case "CATEGORIA_NOME_DUPLICADO":
      return "Já existe uma categoria com esse nome nesse tipo.";
    case "CATEGORIA_DUPLICADA":
      return "Não foi possível criar a categoria: já existe uma com esse identificador.";
    case "CATEGORIA_INEXISTENTE":
      return "Essa categoria não existe mais. Atualize a página e tente de novo.";
    case "CATEGORIA_INVALIDA":
      return "Escolha um tipo válido para a categoria.";
    case "ESTADO_NAO_PRONTO":
      return "Ainda estamos carregando seus dados. Tente de novo em instantes.";
    default:
      return "Não foi possível salvar a categoria. Confira os dados e tente de novo.";
  }
}
