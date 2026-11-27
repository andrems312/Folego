/**
 * Helpers de Configurações — PUROS, sem React.
 *
 * `interpretarMargem`: converte o texto digitado da folga de segurança em centavos
 * (vazio = zero; rejeita inválido e negativo — mesma regra de escrita do domínio,
 * Etapa A). `previsaoLivre`: calcula, a partir do estado atual, qual seria o
 * "Livre pra usar" com uma margem hipotética — reutilizando os cálculos do domínio
 * (`saldoReal`, `comprometido`), sem reimplementar nenhuma fórmula.
 */
import { comprometido, saldoReal } from "@/domain";
import { parseBRLParaCentavos } from "@/domain";
import type { Centavos, EstadoFinanceiro } from "@/domain";

export type ResultadoMargem =
  | { ok: true; centavos: Centavos }
  | { ok: false; erro: string };

export function interpretarMargem(texto: string): ResultadoMargem {
  const t = texto.trim();
  if (t === "") return { ok: true, centavos: 0 }; // vazio = sem folga
  const centavos = parseBRLParaCentavos(t);
  if (centavos === null) {
    return { ok: false, erro: "Informe um valor válido (ex.: 1.000,00)." };
  }
  if (centavos < 0) {
    return { ok: false, erro: "A folga não pode ser negativa." };
  }
  return { ok: true, centavos };
}

/**
 * "Livre pra usar" que resultaria de uma margem hipotética, para pré-visualização
 * ao vivo. Fórmula canônica: max(0, saldoReal − comprometido − margem).
 */
export function previsaoLivre(
  estado: EstadoFinanceiro,
  margem: Centavos,
): Centavos {
  return Math.max(0, saldoReal(estado) - comprometido(estado) - margem);
}
