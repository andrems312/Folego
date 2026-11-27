/**
 * Migração do estado persistido entre versões de schema (Entrega 2.9 / Etapa B).
 *
 * PURO, sem React e sem tocar no armazenamento. Recebe o `versao` + `estado` de um
 * envelope lido do localStorage e devolve o `estado` normalizado para a versão
 * ATUAL, pronto para passar pela porta de validação do domínio
 * (`carregarEstadoFinanceiro`). Não valida aqui — só transforma a forma.
 *
 * Princípio: a migração NUNCA recria, substitui, zera ou modifica dados
 * financeiros. A única transformação v1→v2 é ADICIONAR `config.onboardingConcluido`
 * = true (quem já tinha estado persistido já estava usando o app e não deve ser
 * mandado ao onboarding). Movimentações, pagamentos/recebimentos parciais, reservas,
 * saldo de abertura e margem são preservados intactos.
 */

import { CATEGORIAS_INICIAIS } from "@/domain";

/** Versão atual do schema do estado persistido (envelope `{ versao, estado }`). */
export const VERSAO_ESTADO = 3;

export type ResultadoMigracao =
  | { ok: true; estado: unknown }
  | { ok: false; mensagem: string };

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * v1 → v2: adiciona `onboardingConcluido: true` à config, sem mutar a entrada. Se a
 * estrutura não tiver o formato esperado, devolve como está e deixa a validação de
 * fronteira rejeitar (não inventa dados).
 */
function migrarV1paraV2(estado: unknown): unknown {
  if (!ehObjeto(estado) || !ehObjeto(estado.config)) return estado;
  return {
    ...estado,
    config: { ...estado.config, onboardingConcluido: true },
  };
}

/**
 * v2 → v3: adiciona as categorias padrão a quem ainda não tem, sem mutar a entrada
 * e sem tocar em nenhum dado financeiro. Se já houver `categorias`, mantém como está.
 */
function migrarV2paraV3(estado: unknown): unknown {
  if (!ehObjeto(estado) || Array.isArray(estado.categorias)) return estado;
  return { ...estado, categorias: [...CATEGORIAS_INICIAIS] };
}

/**
 * Normaliza o conteúdo de um envelope para a versão atual, aplicando as migrações
 * em cadeia (v1→v2→v3). Versão atual passa direto; versão desconhecida é
 * recuperação segura, sem sobrescrever nada.
 */
export function migrarEnvelope(versao: unknown, estado: unknown): ResultadoMigracao {
  if (versao === VERSAO_ESTADO) return { ok: true, estado };
  if (versao === 2) return { ok: true, estado: migrarV2paraV3(estado) };
  if (versao === 1) {
    return { ok: true, estado: migrarV2paraV3(migrarV1paraV2(estado)) };
  }
  return {
    ok: false,
    mensagem: `Versão dos dados salvos desconhecida (v${String(versao)}).`,
  };
}
