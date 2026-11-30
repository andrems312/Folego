import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";

/**
 * Entrega 2.9 / G3 — testes E2E de integração de categorias.
 *
 * Fecham as lacunas L1 da auditoria: persistência real após reload (A) e reflexão
 * do nome renomeado em Movimentações (B) e Relatórios (C), SEM perder a identidade
 * (id) da categoria nem a movimentação vinculada.
 *
 * Reuso dos padrões existentes: `semearDemo` (condicional, sobrevive ao reload) e,
 * para B/C, um seed condicional local v3 (mesmo mecanismo: só semeia se o storage
 * estiver vazio). A navegação entre telas é por cliques no masthead (client-side),
 * que NÃO dispara `addInitScript` — logo o estado persistido não é reinjetado.
 */

const CHAVE = "folego:estado:v1";

// Semeia um envelope v3 APENAS se o armazenamento estiver vazio (mesmo padrão de
// `semearDemo`). Assim o estado mantido/reidratado pelo app sobrevive a um reload.
async function semearSeVazioV3(page: Page, estado: unknown): Promise<void> {
  await page.addInitScript(
    (dados) => {
      try {
        if (!window.localStorage.getItem(dados.chave)) {
          window.localStorage.setItem(dados.chave, dados.valor);
        }
      } catch {
        /* ignore */
      }
    },
    { chave: CHAVE, valor: JSON.stringify({ versao: 3, estado }) },
  );
}

// Seção "Categorias" por tipo (escopo por título), igual ao padrão de categorias.spec.
function grupo(page: Page, titulo: "Entradas" | "Saídas" | "Retiradas") {
  return page.getByRole("region", { name: titulo });
}

function grafico(page: Page) {
  return page.getByRole("figure", { name: /Para onde o dinheiro foi/ });
}

// Data no mês corrente (dia fixo no meio do mês) — relativa ao ambiente, nunca
// absoluta, garantindo que a movimentação caia no período "Este mês" do relatório.
function diaDoMesAtual(dia: number): string {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${String(dia).padStart(2, "0")}`;
}

function categoriasComPersonalizada() {
  return [
    { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
    { id: "materiais", nome: "Materiais", tipo: "saida", ativa: true },
    { id: "deslocamento", nome: "Deslocamento/combustível", tipo: "saida", ativa: true },
    { id: "ferramentas", nome: "Ferramentas", tipo: "saida", ativa: true },
    { id: "impostos", nome: "Impostos", tipo: "saida", ativa: true },
    { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
    { id: "cat-mao", nome: "Mão de obra", tipo: "saida", ativa: true }, // personalizada
  ];
}

// Lê o estado efetivamente persistido no armazenamento (prova de persistência real).
async function lerEstadoPersistido(page: Page) {
  return page.evaluate((chave) => {
    const raw = window.localStorage.getItem(chave);
    return raw
      ? (JSON.parse(raw) as {
          estado: {
            categorias?: { id: string; nome: string; tipo: string; ativa: boolean }[];
            movimentacoes: { id: string; categoriaId: string }[];
          };
        })
      : null;
  }, CHAVE);
}

test("A — cria categoria e persiste após reload (sem reinjetar o estado)", async ({
  page,
}) => {
  await semearDemo(page); // 6 padrão; condicional, sobrevive ao reload
  await page.goto("/config");

  // Cria uma categoria personalizada com nome único (não existe no seed).
  await page.getByLabel("Nome", { exact: true }).fill("Consultoria");
  await page.getByRole("button", { name: "Entrada", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByText("Categoria criada.").first()).toBeVisible();
  await expect(grupo(page, "Entradas").getByText("Consultoria")).toBeVisible();

  // Persistência real no armazenamento (antes do reload).
  const antes = await lerEstadoPersistido(page);
  expect(
    antes?.estado.categorias?.find((c) => c.nome === "Consultoria"),
  ).toMatchObject({ nome: "Consultoria", tipo: "entrada", ativa: true });

  // Recarrega: `semearDemo` é condicional e NÃO reinjeta — o app reidrata o estado.
  await page.reload();

  // Continua presente no grupo correto após a reidratação.
  await expect(grupo(page, "Entradas").getByText("Consultoria")).toBeVisible();

  // Nome, tipo e estado ativo corretos após reidratar.
  const depois = await lerEstadoPersistido(page);
  expect(
    depois?.estado.categorias?.find((c) => c.nome === "Consultoria"),
  ).toMatchObject({ nome: "Consultoria", tipo: "entrada", ativa: true });
});

test("B — renomear reflete em Movimentações sem perder o vínculo nem a identidade", async ({
  page,
}) => {
  await semearSeVazioV3(page, {
    config: { saldoAbertura: 300_000, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: categoriasComPersonalizada(),
    movimentacoes: [
      {
        id: "mov-mao",
        tipo: "saida",
        valor: 50_000,
        data: diaDoMesAtual(15),
        categoriaId: "cat-mao",
        status: "realizado",
        descricao: "Serviço do pedreiro",
      },
    ],
  });
  await page.goto("/config");

  // Renomeia a personalizada (inline) — o id permanece o mesmo.
  await grupo(page, "Saídas")
    .getByRole("button", { name: "Renomear Mão de obra" })
    .click();
  await page.getByLabel("Novo nome para Mão de obra").fill("Mão de obra qualificada");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Categoria renomeada.")).toBeVisible();
  await expect(
    grupo(page, "Saídas").getByText("Mão de obra qualificada"),
  ).toBeVisible();

  // Navega a Movimentações pelo masthead (client-side, sem reload).
  await page.getByRole("link", { name: "Movimentações" }).first().click();
  await expect(page).toHaveURL(/\/movimentacoes$/);

  // A movimentação vinculada exibe o novo nome.
  const linha = page.locator("li", { hasText: "Serviço do pedreiro" });
  await expect(linha).toBeVisible();
  await expect(linha.getByText(/Mão de obra qualificada/)).toBeVisible();

  // Identidade preservada: id da categoria inalterado; movimentação ainda vinculada.
  const estado = await lerEstadoPersistido(page);
  expect(estado?.estado.categorias?.find((c) => c.id === "cat-mao")).toMatchObject({
    id: "cat-mao",
    nome: "Mão de obra qualificada",
    tipo: "saida",
  });
  expect(
    estado?.estado.movimentacoes.find((m) => m.id === "mov-mao")?.categoriaId,
  ).toBe("cat-mao");
});

test("C — renomear reflete em Relatórios preservando valor e agrupamento", async ({
  page,
}) => {
  await semearSeVazioV3(page, {
    config: { saldoAbertura: 300_000, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: categoriasComPersonalizada(),
    movimentacoes: [
      {
        id: "mov-mao",
        tipo: "saida",
        valor: 50_000, // R$ 500,00 — despesa paga no mês atual
        data: diaDoMesAtual(15),
        categoriaId: "cat-mao",
        status: "realizado",
        descricao: "Serviço do pedreiro",
      },
    ],
  });
  await page.goto("/relatorios");

  // Nome ORIGINAL no agrupamento de despesas (período "Este mês", despesa paga).
  const fig = grafico(page);
  await expect(fig).toBeVisible();
  await expect(
    fig.locator("li", { hasText: "Mão de obra" }).getByText(/R\$\s*500,00/),
  ).toBeVisible();

  // Renomeia em Config (navegação por link, sem reload).
  await page.getByRole("link", { name: "Configurações" }).first().click();
  await expect(page).toHaveURL(/\/config$/);
  await grupo(page, "Saídas")
    .getByRole("button", { name: "Renomear Mão de obra" })
    .click();
  await page.getByLabel("Novo nome para Mão de obra").fill("Mão de obra qualificada");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Categoria renomeada.")).toBeVisible();

  // Volta a Relatórios.
  await page.getByRole("link", { name: "Relatórios" }).first().click();
  await expect(page).toHaveURL(/\/relatorios$/);

  // NOVO nome no mesmo agrupamento, com o MESMO valor financeiro.
  const fig2 = grafico(page);
  await expect(
    fig2
      .locator("li", { hasText: "Mão de obra qualificada" })
      .getByText(/R\$\s*500,00/),
  ).toBeVisible();

  // Identidade preservada: id inalterado; vínculo da movimentação intacto.
  const estado = await lerEstadoPersistido(page);
  expect(estado?.estado.categorias?.find((c) => c.id === "cat-mao")?.nome).toBe(
    "Mão de obra qualificada",
  );
  expect(
    estado?.estado.movimentacoes.find((m) => m.id === "mov-mao")?.categoriaId,
  ).toBe("cat-mao");
});
