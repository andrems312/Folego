/**
 * Estado inicial de um usuário NOVO (Entrega 2.9 / Etapa B).
 *
 * Sem dados de demonstração: saldo de abertura e margem zerados, sem movimentações
 * nem reservas, e `onboardingConcluido: false` (o onboarding fica pendente até ser
 * concluído — a interface chega na Etapa C). É um `EstadoFinanceiro` válido perante
 * o schema do domínio e não gera nenhuma inconsistência de cálculo.
 *
 * O `estadoDemo` (src/demo/fixtures.ts) continua existindo para uso EXPLÍCITO em
 * testes/demonstrações, mas não é mais carregado automaticamente.
 */
import { CATEGORIAS_INICIAIS } from "@/domain";
import type { EstadoFinanceiro } from "@/domain";

export const ESTADO_INICIAL_VAZIO: EstadoFinanceiro = {
  config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: false },
  movimentacoes: [],
  reservas: [],
  categorias: [...CATEGORIAS_INICIAIS],
};
