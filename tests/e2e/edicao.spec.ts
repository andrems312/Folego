import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";

test.beforeEach(({ page }) => semearDemo(page));

/**
 * Etapa C (edição) — agora acionada pela folha de detalhe (Etapa D).
 * Seed: m2 "Combustível da semana" (saída realizada — valor bloqueado); m4 "Material"
 * (pendente — valor editável; reduzir p/ R$ 1.000,00 leva o livre a R$ 1.480,00).
 */

const CHAVE = "folego:estado:v1";

const SAIDA_REALIZADA = "Combustível da semana"; // m2 (saída realizada — valor bloqueado)
const CONTA = "Material"; // m4
const PREVISTA = "Serviço concluído"; // m5

async function semearEstado(page: Page, estado: unknown): Promise<void> {
  await page.addInitScript(
    (dados) => {
      try {
        window.localStorage.setItem(dados.chave, dados.valor);
      } catch {
        /* ignore */
      }
    },
    { chave: CHAVE, valor: JSON.stringify({ versao: 1, estado }) },
  );
}

// Semeia diretamente um envelope v3 (com `categorias` explícitas) — necessário para
// cenários com categoria inativa, que a migração a partir de v1/v2 não produz.
async function semearEstadoV3(page: Page, estado: unknown): Promise<void> {
  await page.addInitScript(
    (dados) => {
      try {
        window.localStorage.setItem(dados.chave, dados.valor);
      } catch {
        /* ignore */
      }
    },
    { chave: CHAVE, valor: JSON.stringify({ versao: 3, estado }) },
  );
}

// Catálogo-base com uma categoria de saída (materiais) INATIVA, para os cenários F3.
function categoriasComMateriaisInativa() {
  return [
    { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
    { id: "materiais", nome: "Materiais", tipo: "saida", ativa: false },
    { id: "deslocamento", nome: "Deslocamento/combustível", tipo: "saida", ativa: true },
    { id: "ferramentas", nome: "Ferramentas", tipo: "saida", ativa: true },
    { id: "impostos", nome: "Impostos", tipo: "saida", ativa: true },
    { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
  ];
}

function heroLivre(page: Page) {
  return page
    .getByText("Livre pra usar", { exact: true })
    .locator("xpath=following-sibling::p[1]");
}

function naContaHoje(page: Page) {
  return page
    .getByText("Na conta hoje", { exact: true })
    .locator("xpath=following-sibling::dd");
}

async function abrirDetalhe(page: Page, texto: string) {
  await page
    .locator("li", { hasText: texto })
    .getByRole("button", { name: /Abrir detalhes/ })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

async function abrirEdicao(page: Page, texto: string) {
  const detalhe = await abrirDetalhe(page, texto);
  await detalhe.getByRole("button", { name: "Editar" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

test("edita informações não-financeiras de uma realizada; valor fica bloqueado", async ({
  page,
}) => {
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, SAIDA_REALIZADA);

  await expect(ed.getByText(/não pode ser alterado/i)).toBeVisible();
  await expect(ed.locator("#valor-edicao")).toHaveCount(0);

  // Troca entre categorias ATIVAS do mesmo tipo (saída): deslocamento → ferramentas.
  await ed.getByLabel("Categoria").selectOption({ value: "ferramentas" });
  await ed.getByLabel("Descrição (opcional)").fill("Combustível revisado");
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Lançamento atualizado.")).toBeVisible();

  const linha = page.locator("li", { hasText: "Combustível revisado" });
  await expect(linha).toBeVisible();
  await expect(linha.getByText(/Ferramentas/)).toBeVisible();

  // Edição não-financeira não altera o saldo em conta.
  await page.getByRole("link", { name: "Visão geral" }).first().click();
  await expect(naContaHoje(page)).toHaveText(/4\.280,00/);
  await page.reload();
  await page.getByRole("link", { name: "Movimentações" }).first().click();
  await expect(page.getByText("Combustível revisado")).toBeVisible();
});

test("edição de uma saída oferece só categorias de saída (não mistura tipos)", async ({
  page,
}) => {
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, CONTA); // m4 "Material" — saída pendente

  const select = ed.getByLabel("Categoria");
  // Categorias de saída disponíveis.
  await expect(select.locator("option[value='materiais']")).toHaveCount(1);
  await expect(select.locator("option[value='deslocamento']")).toHaveCount(1);
  await expect(select.locator("option[value='ferramentas']")).toHaveCount(1);
  await expect(select.locator("option[value='impostos']")).toHaveCount(1);
  // Categorias de outros tipos NÃO aparecem.
  await expect(select.locator("option[value='servicos']")).toHaveCount(0);
  await expect(select.locator("option[value='retirada']")).toHaveCount(0);
});

test("movimentação com categoria inativa: continua selecionada, visível e editável sem perder a categoria", async ({
  page,
}) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: categoriasComMateriaisInativa(),
    movimentacoes: [
      {
        id: "x1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-10",
        categoriaId: "materiais", // categoria agora INATIVA
        status: "pendente",
        descricao: "Compra antiga",
      },
    ],
  });
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, "Compra antiga");

  const select = ed.getByLabel("Categoria");
  // A categoria inativa atual permanece SELECIONADA e presente como opção.
  await expect(select).toHaveValue("materiais");
  await expect(select.locator("option[value='materiais']")).toHaveCount(1);
  // As ativas do tipo também estão disponíveis para uma eventual troca.
  await expect(select.locator("option[value='ferramentas']")).toHaveCount(1);

  // Editar outro campo NÃO força trocar a categoria inativa: o registro é preservado.
  await ed.getByLabel("Descrição (opcional)").fill("Compra antiga revisada");
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Lançamento atualizado.")).toBeVisible();

  const linha = page.locator("li", { hasText: "Compra antiga revisada" });
  await expect(linha).toBeVisible();
  await expect(linha.getByText(/Materiais/)).toBeVisible(); // categoria preservada
});

test("troca de uma categoria inativa por uma ativa compatível é aplicada", async ({
  page,
}) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: categoriasComMateriaisInativa(),
    movimentacoes: [
      {
        id: "x1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-10",
        categoriaId: "materiais", // inativa
        status: "pendente",
        descricao: "Compra a recategorizar",
      },
    ],
  });
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, "Compra a recategorizar");

  // O usuário escolhe uma categoria ATIVA e compatível (saída): ferramentas.
  await ed.getByLabel("Categoria").selectOption({ value: "ferramentas" });
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  const linha = page.locator("li", { hasText: "Compra a recategorizar" });
  await expect(linha.getByText(/Ferramentas/)).toBeVisible();
});

test("edita o valor de uma conta pendente; resumo reage e persiste", async ({
  page,
}) => {
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, CONTA);
  await ed.getByLabel("Valor").fill("1.000,00");
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Lançamento atualizado.")).toBeVisible();

  const linha = page.locator("li", { hasText: CONTA });
  await expect(linha.getByText(/1\.000,00/)).toBeVisible();
  await expect(linha.getByText("A pagar", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Visão geral" }).first().click();
  await expect(heroLivre(page)).toHaveText(/1\.480,00/);
  await page.reload();
  await expect(heroLivre(page)).toHaveText(/1\.480,00/);
});

test("editar valor abaixo do já pago é barrado; folha aberta e estado intacto", async ({
  page,
}) => {
  await semearEstado(page, {
    config: { saldoAbertura: 200_000, margemSeguranca: 0 },
    reservas: [],
    movimentacoes: [
      {
        id: "p1",
        tipo: "saida",
        valor: 100_000,
        data: "2026-03-10",
        categoriaId: "materiais",
        status: "pendente",
        valorPago: 40_000,
        descricao: "Conta parcial edit",
      },
    ],
  });
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, "Conta parcial edit");
  await ed.getByLabel("Valor").fill("300,00");
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(ed).toBeVisible();
  await expect(ed.getByText(/menor do que você já pagou/i)).toBeVisible();
  await expect(ed.getByLabel("Valor")).toHaveValue("300,00");

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page
      .locator("li", { hasText: "Conta parcial edit" })
      .getByText(/Parcial · falta R\$\s*600,00/),
  ).toBeVisible();
});

test("foco: abre a edição pelo detalhe e retorna à linha ao fechar (Escape)", async ({
  page,
}) => {
  await page.goto("/movimentacoes");
  const gatilho = page
    .locator("li", { hasText: PREVISTA })
    .getByRole("button", { name: /Abrir detalhes/ });
  await gatilho.click();
  await page.getByRole("dialog").getByRole("button", { name: "Editar" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const focoNoDialogo = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    const ativo = document.activeElement;
    return !!(d && ativo && d.contains(ativo));
  });
  expect(focoNoDialogo).toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(gatilho).toBeFocused();
});

/**
 * Entrega 2.9 / F4-C2 — edição de movimentação histórica cuja categoria ficou
 * inativa e sem outras ativas compatíveis do tipo. A edição (F3) preserva a
 * categoria atual como única opção; aqui confirmamos que salvar outros campos não
 * perde nem invalida o vínculo histórico. Não altera a implementação de edição.
 */
test("edição: categoria histórica inativa é preservada quando não há outras ativas do tipo", async ({
  page,
}) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: [
      { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
      { id: "impostos", nome: "Impostos", tipo: "saida", ativa: false }, // inativa, usada abaixo
      { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
      // Nenhuma outra categoria de SAÍDA ativa.
    ],
    movimentacoes: [
      {
        id: "x1",
        tipo: "saida",
        valor: 10_000,
        data: "2026-03-10",
        categoriaId: "impostos",
        status: "pendente",
        descricao: "Conta histórica",
      },
    ],
  });
  await page.goto("/movimentacoes");
  const ed = await abrirEdicao(page, "Conta histórica");

  const select = ed.getByLabel("Categoria");
  // A categoria histórica inativa permanece selecionada e é a ÚNICA opção
  // (não há outras saídas ativas para oferecer).
  await expect(select).toHaveValue("impostos");
  await expect(select.locator("option")).toHaveCount(1);
  await expect(select.locator("option[value='impostos']")).toHaveCount(1);

  // Salva uma alteração em outro campo sem tocar na categoria.
  await ed.getByLabel("Descrição (opcional)").fill("Conta histórica revisada");
  await ed.getByRole("button", { name: "Salvar alterações" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Lançamento atualizado.")).toBeVisible();

  // O vínculo histórico foi preservado (nome resolvido mesmo inativa).
  const linha = page.locator("li", { hasText: "Conta histórica revisada" });
  await expect(linha.getByText(/Impostos/)).toBeVisible();

  // Persistência real: o estado gravado mantém a categoria histórica e a nova
  // descrição (lido do storage; o seed deste spec é incondicional e re-semearia no
  // reload, então verificamos o que foi efetivamente persistido).
  const mov = await page.evaluate(() => {
    const raw = window.localStorage.getItem("folego:estado:v1");
    const env = raw ? JSON.parse(raw) : null;
    return (
      env?.estado?.movimentacoes?.find(
        (m: { id: string }) => m.id === "x1",
      ) ?? null
    );
  });
  expect(mov).toMatchObject({
    categoriaId: "impostos",
    descricao: "Conta histórica revisada",
  });
});
