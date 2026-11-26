/**
 * Persistência temporária em localStorage (chave versionada).
 *
 * As funções aqui são PURAS (recebem a string crua, não tocam o DOM) — o acesso
 * real ao `localStorage` fica no provider. Isso mantém a lógica de hidratação
 * testável sem navegador.
 *
 * Estratégia de dados inválidos (regra da entrega): se o conteúdo salvo não puder
 * ser validado por `carregarEstadoFinanceiro`, retornamos `invalido` com mensagem;
 * o provider NÃO sobrescreve o armazenamento nesse caso (entra em recuperação).
 */
import { carregarEstadoFinanceiro, EstadoInvalidoError } from "@/domain";
import type { EstadoFinanceiro } from "@/domain";
import { migrarEnvelope, VERSAO_ESTADO } from "./migracoes";
import type { StatusStore } from "./reducer";

/**
 * Slot de armazenamento FIXO. O nome é histórico ("v1"); a versão real do schema
 * vive no campo `versao` do envelope e é migrada em lugar (ver `migracoes.ts`).
 * Mantê-lo estável é o que preserva os dados de usuários existentes — trocar o
 * nome da chave os tornaria invisíveis (pareceriam usuários novos).
 */
export const CHAVE_ESTADO = "folego:estado:v1";
export { VERSAO_ESTADO };

interface Envelope {
  versao: number;
  estado: EstadoFinanceiro;
}

export type ResultadoHidratacao =
  | { tipo: "vazio" }
  | { tipo: "ok"; estado: EstadoFinanceiro }
  | { tipo: "invalido"; mensagem: string };

export function serializarEstado(estado: EstadoFinanceiro): string {
  const envelope: Envelope = { versao: VERSAO_ESTADO, estado };
  return JSON.stringify(envelope);
}

/**
 * Interpreta o conteúdo bruto do armazenamento. Valida o estado com a porta de
 * entrada do domínio (`carregarEstadoFinanceiro`).
 */
export function interpretarArmazenado(raw: string | null): ResultadoHidratacao {
  if (raw === null || raw === "") return { tipo: "vazio" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      tipo: "invalido",
      mensagem: "Os dados salvos estão corrompidos (JSON inválido).",
    };
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { tipo: "invalido", mensagem: "Formato dos dados salvos não reconhecido." };
  }

  const envelope = parsed as { versao?: unknown; estado?: unknown };

  // Normaliza a versão (migração in-place). Versão desconhecida => recuperação
  // segura, sem sobrescrever nada.
  const migrado = migrarEnvelope(envelope.versao, envelope.estado);
  if (!migrado.ok) {
    return { tipo: "invalido", mensagem: migrado.mensagem };
  }

  try {
    const estado = carregarEstadoFinanceiro(migrado.estado);
    return { tipo: "ok", estado };
  } catch (e) {
    const detalhe =
      e instanceof EstadoInvalidoError
        ? e.erros.slice(0, 3).join("; ")
        : "estrutura inválida";
    return { tipo: "invalido", mensagem: `Dados salvos inconsistentes: ${detalhe}.` };
  }
}

/**
 * Regra única de quando gravar: só depois da hidratação (status `pronto`) e com
 * persistência disponível. Garante que o estado inicial nunca sobrescreva o
 * armazenamento antes de a leitura concluir, nem por cima de dados inválidos.
 */
export function devePersistir(
  status: StatusStore,
  persistenciaDisponivel: boolean,
): boolean {
  return status === "pronto" && persistenciaDisponivel;
}
