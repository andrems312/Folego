import { expect, test, type Page } from "@playwright/test";
import { semearDemo } from "./_demo";

test.beforeEach(({ page }) => semearDemo(page));

const CHAVE = "folego:estado:v1";

async function semearVazio(page: Page): Promise<void> {
  await page.addInitScript(
    (chave) => {
      try {
        window.localStorage.setItem(
          chave,
          JSON.stringify({
            versao: 1,
            estado: {
              config: { saldoAbertura: 0, margemSeguranca: 0 },
              movimentacoes: [],
              reservas: [],
            },
          }),
        );
      } catch {
        /* ignore */
      }
    },
    CHAVE,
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

async function abrirFolhaDesktop(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Lançar" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

test("abre e fecha a folha de lançamento (Escape)", async ({ page }) => {
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  await expect(page.getByText("Novo lançamento")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("cria uma entrada recebida e ela aparece na lista", async ({ page }) => {
  await semearVazio(page);
  await page.goto("/movimentacoes");
  await expect(page.getByText(/Nada por aqui ainda/i)).toBeVisible();

  await abrirFolhaDesktop(page);
  await page.getByLabel("Valor").fill("100,00");
  await page.getByLabel("Descrição (opcional)").fill("Serviço de teste");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByText("Lançamento salvo.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Serviço de teste")).toBeVisible();
  await expect(page.getByText(/100,00/).first()).toBeVisible();
});

test("cria uma saída pendente, exibida como 'A pagar'", async ({ page }) => {
  await semearVazio(page);
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);

  await page.getByRole("button", { name: "Saída", exact: true }).click();
  await page.getByLabel("Valor").fill("50,00");
  await page.getByRole("button", { name: "Ainda vou pagar" }).click();
  await page.getByLabel("Descrição (opcional)").fill("Conta de luz");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Conta de luz")).toBeVisible();
  await expect(page.getByText("A pagar")).toBeVisible();
});

test("cria uma retirada", async ({ page }) => {
  await semearVazio(page);
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);

  await page.getByRole("button", { name: "Retirada", exact: true }).click();
  await page.getByLabel("Valor").fill("30,00");
  await page.getByLabel("Descrição (opcional)").fill("Retirada teste");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Retirada teste")).toBeVisible();
  await expect(page.getByText(/30,00/).first()).toBeVisible();
});

test("a Visão geral reflete a criação sem reload", async ({ page }) => {
  await semearVazio(page);
  await page.goto("/");
  await expect(page.getByText("Livre pra usar", { exact: true })).toBeVisible();

  await abrirFolhaDesktop(page);
  await page.getByLabel("Valor").fill("200,00");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/200,00/).first()).toBeVisible();
});

test("valor inválido mostra erro e não fecha a folha", async ({ page }) => {
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  await page.getByLabel("Valor").fill("0,00");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText(/maior que zero/i)).toBeVisible();
});

test("o lançamento persiste após recarregar a página", async ({ page }) => {
  // Sem semear: o seed (demo) é persistido; um addInitScript re-semearia no reload.
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  await page.getByLabel("Valor").fill("77,00");
  await page.getByLabel("Descrição (opcional)").fill("Persistido");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByText("Persistido")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Persistido")).toBeVisible();
});

test("entrada pendente: aparece como 'Previsto' e não entra no 'Livre pra usar'", async ({
  page,
}) => {
  // Sem semear: usa o seed (demo), cujo "Livre pra usar" é estável e persiste no reload.
  await page.goto("/");

  const heroValor = page
    .getByText("Livre pra usar", { exact: true })
    .locator("xpath=following-sibling::p[1]");
  await expect(heroValor).toBeVisible();
  const livreAntes = (await heroValor.textContent())?.trim() ?? "";
  expect(livreAntes).toMatch(/R\$/);

  await abrirFolhaDesktop(page);
  await page.getByLabel("Valor").fill("500,00");
  // Entrada é o tipo padrão; marca a situação como ainda a receber (prevista).
  await page.getByRole("button", { name: "Ainda vou receber" }).click();
  await page.getByLabel("Descrição (opcional)").fill("Serviço agendado e2e");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // O previsto NÃO altera o "Livre pra usar".
  await expect(heroValor).toHaveText(livreAntes);

  // Na listagem, a linha correta está marcada como "Previsto".
  await page.goto("/movimentacoes");
  const linha = page.locator("li", { hasText: "Serviço agendado e2e" });
  await expect(linha).toBeVisible();
  await expect(linha.getByText("Previsto", { exact: true })).toBeVisible();
  await expect(linha.getByText(/500,00/)).toBeVisible();

  // Persiste após recarregar.
  await page.reload();
  await expect(
    page.locator("li", { hasText: "Serviço agendado e2e" }),
  ).toBeVisible();
});

test("foco retorna ao botão que abriu a folha ao fechar (Escape)", async ({
  page,
}) => {
  await page.goto("/movimentacoes");

  const gatilho = page.getByRole("button", { name: "Lançar" });
  await gatilho.click();
  await expect(page.getByRole("dialog")).toBeVisible();

  // O foco entra na folha (fica contido no diálogo), não permanece no gatilho.
  const focoNoDialogo = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    const ativo = document.activeElement;
    return !!(d && ativo && d.contains(ativo));
  });
  expect(focoNoDialogo).toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // E retorna ao botão que a abriu.
  await expect(gatilho).toBeFocused();
});

test("novo lançamento oferece só categorias ativas compatíveis com o tipo", async ({
  page,
}) => {
  await semearVazio(page); // estado vazio → categorias iniciais (todas ativas)
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);

  const select = page.getByLabel("Categoria");
  // Entrada é o tipo padrão: só "Serviços prestados".
  await expect(select.locator("option[value='servicos']")).toHaveCount(1);
  await expect(select.locator("option[value='materiais']")).toHaveCount(0);
  await expect(select.locator("option[value='retirada']")).toHaveCount(0);

  // Saída: categorias de saída aparecem; a de entrada some (não mistura tipos).
  await page.getByRole("button", { name: "Saída", exact: true }).click();
  await expect(select.locator("option[value='materiais']")).toHaveCount(1);
  await expect(select.locator("option[value='ferramentas']")).toHaveCount(1);
  await expect(select.locator("option[value='servicos']")).toHaveCount(0);

  // Retirada: só "Retirada pessoal".
  await page.getByRole("button", { name: "Retirada", exact: true }).click();
  await expect(select.locator("option[value='retirada']")).toHaveCount(1);
  await expect(select.locator("option[value='materiais']")).toHaveCount(0);
});

test("novo lançamento não oferece categoria inativa", async ({ page }) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: [
      { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: true },
      { id: "materiais", nome: "Materiais", tipo: "saida", ativa: false }, // inativa
      { id: "ferramentas", nome: "Ferramentas", tipo: "saida", ativa: true },
      { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: true },
    ],
    movimentacoes: [],
  });
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  await page.getByRole("button", { name: "Saída", exact: true }).click();

  const select = page.getByLabel("Categoria");
  await expect(select.locator("option[value='materiais']")).toHaveCount(0); // inativa fora
  await expect(select.locator("option[value='ferramentas']")).toHaveCount(1); // ativa presente

  // Salvar sem tocar na categoria: o default assume a 1ª ATIVA do tipo (não a inativa).
  await page.getByLabel("Valor").fill("20,00");
  await page.getByLabel("Descrição (opcional)").fill("Nova saída e2e");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const linha = page.locator("li", { hasText: "Nova saída e2e" });
  await expect(linha.getByText(/Ferramentas/)).toBeVisible(); // 1ª (e única) ativa de saída
  await expect(linha.getByText(/Materiais/)).toHaveCount(0); // a inativa não foi usada
});

test("fluxo mobile: abre pela barra inferior e cria, sem overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await semearVazio(page);
  await page.goto("/movimentacoes");

  await page.getByRole("button", { name: "Novo lançamento" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Valor").fill("10,00");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/10,00/).first()).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

/**
 * Entrega 2.9 / F4-C2 — novo lançamento quando o tipo não tem categorias ativas.
 * O domínio continua barrando (CATEGORIA_INVALIDA); aqui validamos a saída de UX:
 * estado vazio contextual, select ausente, botão desabilitado e link para Config.
 */
function catsTodasInativas() {
  return [
    { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: false },
    { id: "materiais", nome: "Materiais", tipo: "saida", ativa: false },
    { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: false },
  ];
}

test("novo lançamento: estado vazio nos três tipos quando não há categorias ativas", async ({
  page,
}) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: catsTodasInativas(),
    movimentacoes: [],
  });
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  const dialog = page.getByRole("dialog");

  for (const [botao, texto] of [
    ["Entrada", "Nenhuma categoria de entrada ativa."],
    ["Saída", "Nenhuma categoria de saída ativa."],
    ["Retirada", "Nenhuma categoria de retirada ativa."],
  ] as const) {
    await dialog.getByRole("button", { name: botao, exact: true }).click();

    // Estado vazio contextual ao tipo.
    await expect(dialog.getByText(texto)).toBeVisible();
    // O select de categoria NÃO é exibido.
    await expect(dialog.locator("#categoria")).toHaveCount(0);
    // "Salvar lançamento" desabilitado.
    await expect(
      dialog.getByRole("button", { name: "Salvar lançamento" }),
    ).toBeDisabled();
    // Link para Configurações aponta para /config.
    await expect(
      dialog.getByRole("link", { name: /Configurações/ }),
    ).toHaveAttribute("href", "/config");
  }
});

test("novo lançamento: alternância entre tipo sem e com categoria ativa", async ({
  page,
}) => {
  await semearEstadoV3(page, {
    config: { saldoAbertura: 0, margemSeguranca: 0, onboardingConcluido: true },
    reservas: [],
    categorias: [
      { id: "servicos", nome: "Serviços prestados", tipo: "entrada", ativa: false }, // sem ativa
      { id: "materiais", nome: "Materiais", tipo: "saida", ativa: true }, // com ativa
      { id: "retirada", nome: "Retirada pessoal", tipo: "retirada", ativa: false },
    ],
    movimentacoes: [],
  });
  await page.goto("/movimentacoes");
  await abrirFolhaDesktop(page);
  const dialog = page.getByRole("dialog");
  const salvar = dialog.getByRole("button", { name: "Salvar lançamento" });

  // Entrada (tipo inicial) sem ativas: estado vazio e botão bloqueado.
  await expect(dialog.getByText("Nenhuma categoria de entrada ativa.")).toBeVisible();
  await expect(dialog.locator("#categoria")).toHaveCount(0);
  await expect(salvar).toBeDisabled();

  // Troca para Saída (tem ativa): select reaparece com a categoria válida; botão habilita.
  await dialog.getByRole("button", { name: "Saída", exact: true }).click();
  await expect(dialog.locator("#categoria")).toBeVisible();
  await expect(
    dialog.locator("#categoria").locator("option[value='materiais']"),
  ).toHaveCount(1);
  await dialog.getByLabel("Valor").fill("10,00");
  await expect(salvar).toBeEnabled();

  // Retorna para Entrada: o estado vazio e o bloqueio voltam.
  await dialog.getByRole("button", { name: "Entrada", exact: true }).click();
  await expect(dialog.getByText("Nenhuma categoria de entrada ativa.")).toBeVisible();
  await expect(dialog.locator("#categoria")).toHaveCount(0);
  await expect(salvar).toBeDisabled();
});
