"use client";

import { useFinanceiro } from "@/state/estado-financeiro-provider";
import { Onboarding } from "./onboarding";

/**
 * Porta de entrada do app (Entrega 2.9 / Etapa C). Mostra o onboarding apenas para
 * um usuário NOVO: estado pronto e `onboardingConcluido !== true`.
 *
 * Importante — só dispara em `status === "pronto"`. Durante `carregando` renderiza
 * o app (que exibe seus próprios esqueletos); em `dados-invalidos` também renderiza
 * o app, cujas telas mostram a recuperação — assim um estado inválido (cujo seed em
 * memória tem onboarding pendente) NUNCA é confundido com um usuário novo.
 */
export function GateOnboarding({ children }: { children: React.ReactNode }) {
  const { status, estado } = useFinanceiro();

  if (status === "pronto" && estado.config.onboardingConcluido !== true) {
    return <Onboarding />;
  }
  return <>{children}</>;
}
