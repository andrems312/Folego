/**
 * Categorias do domínio (Entrega 2.9 / Etapa E).
 *
 * `CATEGORIAS_INICIAIS` é o conjunto padrão com que todo estado nasce (ids
 * preservados exatamente como já existiam, para não quebrar movimentações
 * persistidas). `resolverNomeCategoria` dá o nome amigável a partir das categorias
 * do estado — incluindo as inativas (soft-delete), para que lançamentos antigos
 * continuem legíveis. Quando o estado ainda não tem categorias (antes da migração),
 * cai nos padrões; id desconhecido vira "Outros".
 *
 * PURO, sem React. A interface (Etapa F) passará a consumir daqui.
 */
import type { Categoria } from "./types";

export const CATEGORIAS_INICIAIS: readonly Categoria[] = [
  { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
  { id: "materiais", nome: "Materiais", tipo: "saida", ativa: true },
  { id: "deslocamento", nome: "Deslocamento/combustível", tipo: "saida", ativa: true },
  { id: "ferramentas", nome: "Ferramentas", tipo: "saida", ativa: true },
  { id: "impostos", nome: "Impostos", tipo: "saida", ativa: true },
  { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
];

/** Nome amigável de uma categoria a partir da lista do estado (fallback "Outros"). */
export function resolverNomeCategoria(
  categorias: readonly Categoria[] | undefined,
  categoriaId: string | null | undefined,
): string {
  if (!categoriaId) return "Outros";
  const lista =
    categorias && categorias.length > 0 ? categorias : CATEGORIAS_INICIAIS;
  return lista.find((c) => c.id === categoriaId)?.nome ?? "Outros";
}

/** Categorias ativas de um tipo, preservando a ordem (para o seletor de lançamento). */
export function categoriasAtivasDoTipo(
  categorias: readonly Categoria[] | undefined,
  tipo: Categoria["tipo"],
): Categoria[] {
  const lista =
    categorias && categorias.length > 0 ? categorias : CATEGORIAS_INICIAIS;
  return lista.filter((c) => c.ativa && c.tipo === tipo);
}
