/**
 * Interpretação dos valores digitados no onboarding — PURO, sem React.
 *
 * Converte o que o usuário digita (saldo de abertura e margem, opcional) em
 * centavos para a operação de domínio `concluirOnboarding`. Campo vazio = zero
 * (ambos podem ser zero). Rejeita texto inválido e valores negativos nesta
 * primeira versão — coerente com a regra de escrita do domínio (Etapa A).
 */
import { parseBRLParaCentavos } from "@/domain";
import type { Centavos } from "@/domain";

export type ResultadoValoresOnboarding =
  | { ok: true; saldoAbertura: Centavos; margemSeguranca: Centavos }
  | { ok: false; campo: "saldo" | "margem"; erro: string };

function interpretarCampo(
  texto: string,
): { ok: true; centavos: Centavos } | { ok: false; erro: string } {
  const t = texto.trim();
  if (t === "") return { ok: true, centavos: 0 }; // vazio = zero
  const centavos = parseBRLParaCentavos(t);
  if (centavos === null) {
    return { ok: false, erro: "Informe um valor válido (ex.: 1.500,00)." };
  }
  if (centavos < 0) {
    return { ok: false, erro: "O valor não pode ser negativo." };
  }
  return { ok: true, centavos };
}

/** Saldo e margem digitados → centavos validados (saldo primeiro; margem opcional). */
export function interpretarValoresOnboarding(
  saldoTexto: string,
  margemTexto: string,
): ResultadoValoresOnboarding {
  const saldo = interpretarCampo(saldoTexto);
  if (!saldo.ok) return { ok: false, campo: "saldo", erro: saldo.erro };
  const margem = interpretarCampo(margemTexto);
  if (!margem.ok) return { ok: false, campo: "margem", erro: margem.erro };
  return {
    ok: true,
    saldoAbertura: saldo.centavos,
    margemSeguranca: margem.centavos,
  };
}
