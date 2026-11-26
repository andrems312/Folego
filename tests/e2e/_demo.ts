import type { Page } from "@playwright/test";

/**
 * Semeadura EXPLÍCITA do estado de demonstração (Entrega 2.9 / Etapa B).
 *
 * Desde a Etapa B o app não carrega mais o demo automaticamente — usuários novos
 * começam vazios. Os testes que precisam dos dados do exemplo (§2.5) passam a
 * pedi-lo explicitamente com `semearDemo(page)`. Réplica fiel de
 * `src/demo/fixtures.ts`, com as mesmas datas relativas (UTC) e, aqui, já como
 * envelope v2 com `onboardingConcluido: true` (usuário existente).
 *
 * Testes que semeiam um estado próprio depois (addInitScript posterior) o
 * sobrescrevem normalmente — o último script de init vence.
 */
function hojeMais(dias: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

export function estadoDemo() {
  return {
    config: { saldoAbertura: 300_000, margemSeguranca: 100_000, onboardingConcluido: true },
    reservas: [{ id: "r-impostos", nome: "Impostos", alvo: 120_000, saldoAtual: 80_000 }],
    movimentacoes: [
      { id: "m1", tipo: "entrada", valor: 200_000, data: hojeMais(-6), categoriaId: "servicos", status: "realizado", formaPagamento: "pix", descricao: "Instalação elétrica — cliente Marcos" },
      { id: "m2", tipo: "saida", valor: 50_000, data: hojeMais(-4), categoriaId: "deslocamento", status: "realizado", formaPagamento: "dinheiro", descricao: "Combustível da semana" },
      { id: "m3", tipo: "retirada", valor: 22_000, data: hojeMais(-2), categoriaId: "retirada", status: "realizado", descricao: "Retirada pessoal" },
      { id: "m4", tipo: "saida", valor: 115_000, data: hojeMais(5), categoriaId: "materiais", status: "pendente", descricao: "Material — fornecedor" },
      { id: "m5", tipo: "entrada", valor: 150_000, data: hojeMais(8), categoriaId: "servicos", status: "pendente", descricao: "Serviço concluído — aguardando Pix" },
      { id: "m6", tipo: "entrada", valor: 90_000, data: hojeMais(12), categoriaId: "servicos", status: "pendente", descricao: "Manutenção — aguardando pagamento" },
    ],
  };
}

/**
 * Semeia o demo apenas se o armazenamento estiver vazio — espelhando o antigo
 * seed-default do provider. Assim o estado persistido pelo app (ex.: após um
 * pagamento ou nova reserva) SOBREVIVE a um `reload`, em vez de ser re-semeado.
 * Seeds próprios de cada teste (addInitScript posterior, incondicional) continuam
 * sobrescrevendo normalmente no primeiro carregamento.
 */
export async function semearDemo(page: Page): Promise<void> {
  await page.addInitScript((valor: string) => {
    try {
      if (!window.localStorage.getItem("folego:estado:v1")) {
        window.localStorage.setItem("folego:estado:v1", valor);
      }
    } catch {
      /* ignore */
    }
  }, JSON.stringify({ versao: 2, estado: estadoDemo() }));
}
