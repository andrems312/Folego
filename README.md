# Fôlego

**Controle de caixa para profissionais autônomos e pequenos prestadores de serviço.**
Saiba quanto seu negócio pode respirar.

O Fôlego responde, em segundos, a uma pergunta difícil do dia a dia de quem
trabalha por conta própria: *quanto é mesmo meu pra usar hoje, sem comprometer o
futuro do negócio?* Ele separa com honestidade o que já é seu, o que já tem dono
(contas a pagar, dinheiro guardado) e o que ainda vai entrar.

Todos os dados ficam **apenas no seu navegador** — não há conta, servidor nem
nuvem. A portabilidade é feita por backup local (exportar/importar um arquivo).

---

## Para quem é

Prestadores de serviço e pequenos autônomos (eletricistas, encanadores,
diaristas, técnicos, freelancers) que precisam de uma visão clara do caixa **sem
jargão contábil**. A linguagem e as telas são pensadas para quem não
necessariamente entende de finanças.

## O problema que resolve

Quem trabalha por conta própria costuma confundir *saldo na conta* com *dinheiro
livre*. O Fôlego evita essa armadilha com uma regra central de **anti-dupla-contagem**:
o que está reservado para uma conta a pagar não é contado como disponível duas
vezes. O indicador "Livre pra usar" nunca infla o que você realmente tem.

---

## Funcionalidades (V1)

- **Visão geral** — saldo real, "Livre pra usar", comprometido, margem de
  segurança e um preview do Pulso do Caixa.
- **Movimentações** — entradas, saídas e retiradas; criar, ver detalhe, editar,
  excluir e filtrar por tipo. Valores em centavos inteiros, formatados em pt-BR.
- **Recebimentos e pagamentos** — marcar uma entrada prevista como recebida;
  registrar pagamento **parcial ou integral** de uma conta.
- **Estorno** — desfazer um pagamento ou recebimento lançado por engano, com
  confirmação explícita; a conta volta a pendente/prevista e, quando há reserva
  vinculada rastreada, o valor consumido é devolvido a ela.
- **Reservas** — "envelopes" virtuais dentro do caixa único: criar, editar,
  excluir, guardar e resgatar, com meta opcional. Reservar não é gastar.
- **Categorias** — catálogo editável por tipo: criar, renomear, desativar
  (preservando o histórico) e reativar, em Configurações.
- **Pulso do Caixa (Previsão)** — projeção diária em horizontes de **7, 15 ou 30
  dias**, separando saldo *confirmado* do *projetado* (se o previsto entrar),
  com linha de segurança e o primeiro dia em risco.
- **Relatórios** — resumo do período, tabela por categoria, gráfico de despesas,
  seletor de período e **exportação em CSV**.
- **Backup e portabilidade** — exportar e importar um arquivo de backup local.
- **Configurações** — margem de segurança, gestão de categorias, backup e
  "Recomeçar do zero".
- **Onboarding** de primeiro uso (saldo de abertura e margem).
- **Tema claro/escuro** e navegação responsiva (barra inferior no mobile).

### Como os conceitos se encaixam

- **Movimentação:** um lançamento de entrada, saída ou retirada. O saldo real só
  muda com o que de fato entrou (entrada recebida) ou saiu (valor efetivamente
  pago) — previsões nunca entram no saldo.
- **Pagamento/recebimento:** uma conta pode ser quitada de uma vez ou em partes
  (`valor pago` acumula); uma entrada prevista vira recebida ao ser confirmada.
- **Reserva:** dinheiro separado dentro do mesmo caixa. Aumenta o *comprometido*
  e reduz o *livre*, sem mexer no saldo real. Uma conta vinculada a uma reserva
  é "coberta" por ela, evitando contar o mesmo dinheiro duas vezes.
- **Estorno:** reverte **totalmente** um pagamento/recebimento feito por engano,
  preservando a movimentação (ela volta ao estado anterior, não é apagada).

### Pulso do Caixa e projeções

O Pulso projeta, dia a dia, o **saldo confirmado** (parte de hoje menos o que
vence até cada dia) e o **saldo projetado** (o cenário "se o previsto entrar"),
sempre separados. A *linha de segurança* (margem + reservas ainda não consumidas)
marca o piso que não se deve cruzar, e a projeção aponta o primeiro dia de risco.
A interface apenas consome o resultado — todo cálculo vive no domínio.

### Relatórios e exportação

O relatório agrupa despesas por categoria no período escolhido, com tabela e
gráfico, e permite baixar os dados em **CSV** (arquivo gerado localmente, no seu
navegador).

### Armazenamento, backup e restauração

- Os dados são gravados no **`localStorage` do navegador**, em um envelope
  versionado (`{ versao, estado }`) sob uma chave fixa. Migrações internas
  mantêm estados antigos compatíveis; dados corrompidos entram em um modo de
  recuperação seguro, sem sobrescrever o que estava salvo.
- Como tudo vive só neste navegador, **limpar os dados do site apaga tudo** — por
  isso o backup é a rede de segurança.
- O **backup** é um arquivo JSON (`folego-backup-AAAA-MM-DD.json`) com um
  envelope próprio (`app`, `tipo`, `versaoBackup`, `exportadoEm`, `schema`,
  `estado`). A **importação** mostra uma prévia e substitui **integralmente** os
  dados atuais após confirmação explícita (nunca mescla). O arquivo é lido apenas
  no seu dispositivo.

---

## Tecnologias

- **Next.js 15** (App Router) e **React 19**
- **TypeScript** (modo estrito)
- **Tailwind CSS 3.4** (tokens semânticos, temas claro/escuro)
- **Zod** para validação de fronteira do domínio
- **Vitest** (testes de unidade) e **Playwright** (testes end-to-end)

O **domínio financeiro** (`src/domain`) é puro e independente de React: toda
fórmula e regra vive ali, com testes. A interface consome esse motor e **nunca
recalcula** valores.

## Pré-requisitos

- **Node.js 20 ou superior** (exigido pelo Next 15)
- **npm** (acompanha o Node)

## Instalação

```bash
npm install
```

## Comandos

```bash
npm run dev          # ambiente de desenvolvimento (http://localhost:3000)
npm run build        # build de produção
npm run start        # serve o build de produção
npm run lint         # ESLint (next lint)
npm run typecheck    # checagem de tipos (tsc --noEmit)
npm run test         # testes de unidade (Vitest)
npm run test:watch   # unidade em modo watch
npm run test:coverage# unidade com cobertura
npm run e2e          # testes end-to-end (Playwright)
```

> Os testes end-to-end usam o Chromium do Playwright. Em uma máquina nova, pode
> ser necessário instalar os navegadores com `npx playwright install` antes do
> primeiro `npm run e2e`.

## Estrutura do projeto

```
src/
  app/            # rotas (App Router): Visão geral (/), Movimentações,
                  #   Previsão, Reservas, Relatórios e Configurações
  components/
    ui/           # componentes-base (Button, Money, Sheet, Toast, Icon, ...)
    layout/       # casca e navegação
    movimentacoes/ reservas/ relatorios/ pulso/ config/ onboarding/
  domain/         # motor financeiro puro (cálculos, operações, validação) + testes
  state/          # store (Context + reducer), ações, persistência, migração, backup
  lib/            # utilitários de apresentação (formatação, CSV, mensagens, ...)
  demo/           # dados de demonstração (exemplo do DESIGN.md)
tests/e2e/        # testes end-to-end (Playwright)
```

> **Fonte de verdade de design:** [`DESIGN.md`](./DESIGN.md) — identidade
> livro-caixa editorial, voz humana e o Pulso do Caixa com rigor de instrumento.

---

## Limitações conhecidas e fora do escopo da V1

- **Sem nuvem e sem contas.** Não há login, servidor nem sincronização. Os dados
  **não** são compartilhados entre dispositivos ou navegadores — cada navegador
  tem o seu próprio estado. A portabilidade é manual, via backup.
- **Backup é manual.** Não há backup automático nem agendado; exportar e importar
  são ações do usuário.
- **Recebimento é atômico.** Entradas previstas são confirmadas por inteiro; não
  há recebimento parcial de entradas (o parcelamento existe apenas para contas a
  pagar).
- **Estorno é total.** Desfazer reverte todo o pagamento/recebimento da
  movimentação; não há desfazer de uma parcela específica.
- **Backups de versões anteriores sem rastreador de reserva.** Um pagamento
  vinculado a uma reserva, registrado antes do rastreamento de consumo, não pode
  ser estornado automaticamente (o app informa o motivo e sugere ajuste manual),
  para não corrigir a reserva com um valor incorreto.
- **Sem instruções de deploy neste repositório.** A publicação em um provedor
  específico fica a critério de quem for operar o projeto.

## Status

Primeira versão (V1) em consolidação. O motor financeiro e as áreas de produto
(Movimentações, Previsão, Reservas, Relatórios, Configurações) estão
implementados e cobertos por testes de unidade e end-to-end.
