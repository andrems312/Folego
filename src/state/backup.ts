/**
 * Formato de backup local do Fôlego (Entrega 3.0-B) — PURO, sem React, sem I/O.
 *
 * Um backup é um envelope reconhecível e versionado que embrulha o estado financeiro
 * para export/import local (arquivo .json). Reutiliza a infraestrutura existente —
 * `migrarEnvelope` (migrações de schema) e `carregarEstadoFinanceiro` (porta de
 * validação do domínio) — sem duplicar regra nem criar um segundo modelo financeiro.
 *
 * Duas versões INDEPENDENTES:
 *  - `versaoBackup`: versão do FORMATO DO ARQUIVO (este wrapper). Começa em 1.
 *  - `schema`: versão do ESTADO financeiro contido (o mesmo `versao` do envelope
 *    persistido em localStorage). Hoje `VERSAO_ESTADO` = 3.
 * O formato do arquivo pode evoluir sem mexer no schema do estado, e vice-versa.
 */
import { carregarEstadoFinanceiro, EstadoInvalidoError } from "@/domain";
import type { EstadoFinanceiro } from "@/domain";
import { migrarEnvelope, VERSAO_ESTADO } from "./migracoes";

/** Identificadores fixos que marcam o arquivo como um backup do Fôlego. */
export const APP_ID = "folego";
export const TIPO_BACKUP = "backup";
/** Versão do FORMATO do arquivo de backup (independe do schema do estado). */
export const VERSAO_BACKUP = 1;

/** Envelope de backup. `estado` reusa o `EstadoFinanceiro` do domínio (sem cópia de tipo). */
export interface Backup {
  app: typeof APP_ID;
  tipo: typeof TIPO_BACKUP;
  /** Versão do formato deste arquivo. */
  versaoBackup: number;
  /** Timestamp ISO 8601 de quando o backup foi exportado. */
  exportadoEm: string;
  /** Versão do schema do `estado` contido (= `VERSAO_ESTADO` no momento da exportação). */
  schema: number;
  estado: EstadoFinanceiro;
}

/** Categorias de erro da leitura de um backup — discriminadas, úteis para a UI. */
export type CodigoErroBackup =
  | "JSON_INVALIDO"
  | "FORMATO_INVALIDO"
  | "VERSAO_BACKUP_NAO_SUPORTADA"
  | "SCHEMA_NAO_SUPORTADO"
  | "ESTADO_INVALIDO";

/** Resultado discriminado de `lerBackup`. Em erro, nunca devolve estado parcial. */
export type ResultadoLeituraBackup =
  | {
      ok: true;
      estado: EstadoFinanceiro;
      /** Versão do schema do backup lido (antes de migrar). */
      schemaOriginal: number;
      /** Timestamp ISO 8601 de exportação, tal como veio no envelope (para a prévia). */
      exportadoEm: string;
    }
  | { ok: false; codigo: CodigoErroBackup; erro: string };

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Aceita apenas strings na forma ISO 8601 (com data e hora) que o `Date` reconhece. */
function ehISO8601(v: unknown): v is string {
  if (typeof v !== "string" || v.trim() === "") return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return false;
  return !Number.isNaN(new Date(v).getTime());
}

function erroBackup(
  codigo: CodigoErroBackup,
  erro: string,
): ResultadoLeituraBackup {
  return { ok: false, codigo, erro };
}

/**
 * Monta um backup a partir do estado atual. Determinística: o `exportadoEm` vem por
 * parâmetro (não lê o relógio). Não modifica o estado de entrada (cópia defensiva).
 * Lança se o timestamp não for ISO 8601 válido.
 */
export function montarBackup(
  estado: EstadoFinanceiro,
  exportadoEm: string,
): Backup {
  if (!ehISO8601(exportadoEm)) {
    throw new Error(
      "montarBackup: `exportadoEm` precisa ser um timestamp ISO 8601 válido.",
    );
  }
  return {
    app: APP_ID,
    tipo: TIPO_BACKUP,
    versaoBackup: VERSAO_BACKUP,
    exportadoEm,
    schema: VERSAO_ESTADO,
    // Cópia defensiva: o backup é independente de mutações posteriores do estado.
    estado: JSON.parse(JSON.stringify(estado)) as EstadoFinanceiro,
  };
}

/** Serializa o backup como JSON legível, pronto para salvar em arquivo. */
export function serializarBackup(
  estado: EstadoFinanceiro,
  exportadoEm: string,
): string {
  return JSON.stringify(montarBackup(estado, exportadoEm), null, 2);
}

/**
 * Lê e valida o texto de um arquivo de backup, devolvendo o estado restaurável já
 * migrado e validado — ou um erro discriminado. NÃO toca em localStorage, store,
 * provider nem no estado do app. Em qualquer erro, não devolve estado parcial.
 */
export function lerBackup(texto: string): ResultadoLeituraBackup {
  // 1-2. Parse do JSON.
  let parsed: unknown;
  try {
    parsed = JSON.parse(texto);
  } catch {
    return erroBackup("JSON_INVALIDO", "O arquivo não é um JSON válido.");
  }

  // 3-4. É um backup do Fôlego?
  if (!ehObjeto(parsed)) {
    return erroBackup(
      "FORMATO_INVALIDO",
      "O arquivo não tem o formato de um backup do Fôlego.",
    );
  }
  if (parsed.app !== APP_ID || parsed.tipo !== TIPO_BACKUP) {
    return erroBackup(
      "FORMATO_INVALIDO",
      "O arquivo não parece um backup do Fôlego.",
    );
  }
  const exportadoEm = parsed.exportadoEm;
  if (!ehISO8601(exportadoEm)) {
    return erroBackup(
      "FORMATO_INVALIDO",
      "O backup não tem uma data de exportação válida.",
    );
  }

  // 5. Versão do FORMATO do arquivo.
  if (parsed.versaoBackup !== VERSAO_BACKUP) {
    return erroBackup(
      "VERSAO_BACKUP_NAO_SUPORTADA",
      `Este backup usa um formato não suportado (versão ${String(parsed.versaoBackup)}).`,
    );
  }

  // 6. Schema do estado: inteiro conhecido (1..atual). Futuro/desconhecido rejeitado,
  //    sem tentativa de downgrade.
  const schema = parsed.schema;
  if (
    typeof schema !== "number" ||
    !Number.isInteger(schema) ||
    schema < 1 ||
    schema > VERSAO_ESTADO
  ) {
    return erroBackup(
      "SCHEMA_NAO_SUPORTADO",
      `Este backup foi gerado por uma versão não suportada do app (schema ${String(schema)}).`,
    );
  }

  // 7. Migração reutilizando a cadeia existente (v1→v2→v3).
  const migrado = migrarEnvelope(schema, parsed.estado);
  if (!migrado.ok) {
    return erroBackup("SCHEMA_NAO_SUPORTADO", migrado.mensagem);
  }

  // 8-9. Porta de validação do domínio (obrigatória). Só devolve em caso de sucesso.
  try {
    const estado = carregarEstadoFinanceiro(migrado.estado);
    return { ok: true, estado, schemaOriginal: schema, exportadoEm };
  } catch (e) {
    const detalhe =
      e instanceof EstadoInvalidoError
        ? e.erros.slice(0, 3).join("; ")
        : "estrutura inválida";
    return erroBackup(
      "ESTADO_INVALIDO",
      `Os dados do backup são inválidos: ${detalhe}.`,
    );
  }
}
