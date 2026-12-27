# sdd-kit

Kit pessoal de Spec-Driven Development (SDD), baseado no [github/spec-kit](https://github.com/github/spec-kit), adaptado para uso exclusivo com [Claude Code](https://claude.com/claude-code) e com todo o conteúdo em português.

Este repositório **não é um projeto executável** — é um template para trazer o fluxo SDD para dentro de qualquer projeto novo.

## O que é SDD

Spec-Driven Development inverte a ordem usual: em vez de código guiando a especificação, a especificação (o que o sistema deve fazer e por quê) guia o código. O fluxo completo tem 8 fases, cada uma com seu comando Claude Code (mais etapas opcionais de design e de ambiente local):

| Fase | Comando | O que faz |
|---|---|---|
| 0 | `/constitution` | Define os princípios não-negociáveis do projeto |
| 0.5 | `/architecture` | Detecta (projeto existente) ou define (projeto novo) a arquitetura e convenções de desenvolvimento |
| 0.6 | `/localdev` | (opcional) Analisa o projeto e prepara o ambiente para rodar/testar localmente: guia em `.specify/memory/local-dev.md` + `docker-compose.dev.yml`, `.env.example`, scripts de seed |
| 0.75 | `/design-import` | (opcional) Importa um design do Claude Design e documenta Design System, telas e componentes em `design/` |
| 1 | `/specify` | Transforma uma descrição em linguagem natural numa especificação de feature |
| 2 | `/clarify` | Identifica ambiguidades na spec e resolve via perguntas direcionadas |
| 3 | `/plan` | Gera o plano técnico: pesquisa, modelo de dados, contratos — seguindo `architecture.md` |
| 4 | `/tasks` | Quebra o plano em tarefas executáveis, ordenadas por dependência e fase |
| 5 | `/analyze` | Checagem de consistência entre spec/plan/tasks (somente leitura) |
| 6 | `/implement` | Executa as tarefas na ordem, com TDD, em um agente só |
| 6 (time) | `/team` | Alternativa ao `/implement`: executa com o time de agentes e termina num portão humano (ver [Time de agentes](#time-de-agentes)) |

Cada feature vive em `specs/NNN-nome-da-feature/`, numa branch git própria (`<tipo>/nome-da-feature`), com seus próprios `spec.md`, `plan.md`, `tasks.md` e artefatos de design.

`/constitution` e `/architecture` rodam uma vez por projeto (não por feature) e alimentam `.specify/memory/`: a constituição define POR QUÊ/O QUÊ é inegociável; `architecture.md` define COMO o código é organizado — stack, estrutura de diretórios, convenções de nomenclatura, e onde cada tipo de código novo deve ir. `/plan` e `/tasks` leem `architecture.md` e seguem essas convenções em vez de reinventar a estrutura a cada feature.

`/localdev` também roda uma vez por projeto (e de novo quando a infra local mudar). Ele varre a stack (`architecture.md`, `docker-compose*`, `.env*`, clientes no código) para inventariar tudo que a aplicação precisa para subir — runtime, bancos, brokers, caches, integrações externas — e, para cada dependência que dá para containerizar (Mongo, Kafka, Redis, Postgres, S3...), **pergunta ao usuário** como quer simulá-la, com sugestões e trade-offs. O que **não** roda fiel na máquina (gateway de pagamento, SSO corporativo, API de terceiro) vai para uma seção "Não roda localmente" explícita, com o workaround de cada um (sandbox do fornecedor, feature flag, stub local opcional). No fim grava o guia em `.specify/memory/local-dev.md` e cria os arquivos de infra (`docker-compose.dev.yml`, `.env.example`, scripts de seed/tópicos) — **sem** subir nada e **sem** tocar no código da aplicação. É diferente do `quickstart.md` que `/plan` gera por-feature: `/localdev` é o ambiente inteiro, uma vez.

`/design-import` também roda uma vez por projeto (e de novo quando o design mudar). Ele recebe o caminho de um export do Claude Design já baixado — imagens PNG/PDF, o `.html` do canvas publicado, ou arquivos `.dc.html` — copia os brutos para `design/assets/` e gera documentação em `design/`: `design-system.md` (tokens), `screens/*.md` (uma por tela), `components.md` (inventário de componentes reutilizáveis), `manifest.md` (índice + rastreio tela → feature) e `tokens.*` no formato de estilo do projeto. É opcional; depois que `design/` existe, o fluxo passa a consumi-lo automaticamente em features com UI: `/specify` identifica as telas que a feature realiza e preenche a coluna "Feature" do `manifest.md`; `/plan` mapeia cada tela a uma rota/página e a componentes de `components.md` e usa `tokens.*` como fonte visual; `/tasks` cita o arquivo de design em cada tarefa de UI; `/implement` lê esses arquivos antes de construir a tela. O design nunca sobrepõe a spec — se divergirem, a spec vence e o comando reporta a divergência.

Além dessas fases, o kit traz dois comandos de apoio para git:

| Comando | O que faz |
|---|---|
| `/commit` | Cria um commit com as mudanças atuais do working tree |
| `/push` | Envia os commits da branch atual para o remoto |

### Nomes de branch

As branches seguem `<tipo>/<slug>`, com os tipos do Conventional Commits, os mesmos usados pelo `/commit`:

| Tipo | Para quê | Exemplo |
|---|---|---|
| `feat` | Funcionalidade nova | `feat/energy-consumption-signup` |
| `fix` | Correção de bug | `fix/login-redirect` |
| `chore` | Manutenção, configuração | `chore/update-dependencies` |
| `docs`, `refactor`, `test`, `perf`, `build`, `ci` | Conforme o nome | `refactor/payment-service` |

O `/specify` escolhe o tipo pela descrição e cria a branch junto com a pasta `specs/NNN-<slug>/`. O slug liga uma à outra, então não pode se repetir. O número fica só na pasta e considera também as branches ainda não mescladas que já estão no seu clone.

### Regras de comportamento do fluxo

- **Código sempre em inglês (regra fixa e inegociável do kit).** Todo nome de arquivo, pasta, identificador de código (variável, função, classe, tipo, constante), branch, tabela/coluna, chave de config e recurso de infra é em inglês. Português só é permitido em texto voltado ao usuário final (UI, mensagens exibidas, docs de produto) e na documentação do próprio fluxo SDD (`spec.md`, `plan.md`, `tasks.md`). A regra vem pré-escrita como princípio da constituição (`/constitution` não a remove), aparece nas convenções de `/architecture`, e é aplicada por `/plan`, `/tasks` e `/implement`. Exceção só com justificativa explícita na seção "Restrições Adicionais" da constituição do projeto.
- **Toda dúvida ao usuário vem com opções + campo de texto livre (regra fixa do kit, vale para TODOS os comandos).** Qualquer pergunta, confirmação ou decisão usa `AskUserQuestion` com 2-4 opções concretas (trade-off descrito, recomendada primeiro) e o campo livre "Outro" para quando nenhuma serve — o usuário sempre tem um norte do que decidir e nunca fica preso às opções. Vem pré-escrita como princípio da constituição e como bloco "Regra de perguntas" em cada comando.
- **`/specify` nunca segue em frente com dúvida.** Sempre que surgir qualquer ambiguidade real sobre o que a feature deve fazer, o comando para e pergunta na conversa — não importa quantas perguntas sejam necessárias. Não usa `[NEEDS CLARIFICATION]` como forma de adiar a decisão e continuar escrevendo.
- **`/specify` sempre pergunta a Definição de Pronto (DoD).** Em toda spec — feature, correção de bug, análise, validação, o que for — uma das perguntas obrigatórias é "quais pontos são primordiais para isto estar DONE?". A resposta vira uma checklist verificável em `spec.md`, que `/analyze` confere ter cobertura em `tasks.md` e que `/implement` confirma item a item ao final.
- **`/architecture` segue a mesma regra.** Se o código existente for ambíguo/inconsistente, ou se for um projeto novo, pergunta ao usuário em vez de assumir uma convenção — e confirma o resumo detectado antes de gravar.
- **`/design-import` também segue a regra de dúvida bloqueia.** Se o export estiver ambíguo, incompleto ou não reconhecível, pergunta em vez de inventar valores de token/tela/componente. Se `architecture.md` não deixar claro o formato de tokens em código, pergunta qual gerar.
- **`/localdev` nunca escolhe sozinho como simular uma dependência.** Para cada banco/broker/cache/storage, para e pergunta (uma de cada vez, com opções e trade-offs) como o usuário quer rodá-lo localmente. Nunca escreve um `.env` real nem valores de segredo, nunca sobrescreve `docker-compose*`/`Makefile` existentes (propõe o diff ou um arquivo `*.dev` separado), nunca sobe os serviços, e deixa explícito no guia tudo que **não** roda localmente.
- **`/tasks` organiza o trabalho em fases coerentes** com a feature real (ex.: "Fase 1: Autenticação básica", "Fase 2: Recuperação de senha"), não só num esqueleto genérico fixo repetido sempre igual, e usa `architecture.md` para decidir os caminhos de arquivo.
- **`/push` nunca força push** e sempre confirma o que vai ser enviado antes de rodar `git push`.

## Time de agentes

Treze especialistas e um Tech Lead em `.claude/agents/`. Vão junto com o template, então todo projeto novo já nasce com o time.

| Linha | Agentes | Pode alterar |
|---|---|---|
| **Produto** (decide o quê, com você) | `product-manager` | `product/` |
| **Ataque** (constrói) | `dba`, `backend`, `frontend`, `mobile` | código da sua área |
| **Meio-campo** (sustenta) | `devops`, `qa`, `tech-writer` | infra / testes / documentação |
| **Defesa** (analisa) | `appsec`, `code-reviewer`, `sre`, `support`, `performance` | nada |
| **Orquestração** | `tech-lead` | specs, docs e `release.md` |
| **Produção** | você | — |

### Como usar o time

**1. Tenha o time no projeto**

- **Projeto novo**: crie pelo "Use this template". O time já vem junto.
- **Projeto que já usa uma versão antiga do kit**: copie só o que é do time.

  ```bash
  # dentro do projeto, com este kit clonado ao lado
  KIT=/caminho/para/sdd-kit
  mkdir -p .claude/agents .claude/hooks .claude/commands .claude/skills
  cp -r $KIT/.claude/agents/. .claude/agents/
  cp -r $KIT/.claude/hooks/. .claude/hooks/
  cp $KIT/.claude/commands/team.md $KIT/.claude/commands/product.md .claude/commands/
  cp -r $KIT/.claude/skills/. .claude/skills/
  cp $KIT/.specify/templates/release-template.md $KIT/.specify/templates/product-*.md .specify/templates/
  ```

  Depois junte a chave `hooks` do `.claude/settings.json` do kit no do projeto. **Sem ela, a trava não funciona.**

**2. Abra o projeto como Tech Lead** e confie na pasta quando o Claude Code perguntar:

```bash
claude --agent tech-lead
```

**3. Confira a trava** (uma vez por projeto). Peça: `chame o appsec para rodar "touch x"`. Tem que ser bloqueado.

**4. Prepare a feature** pelo fluxo de sempre e entregue ao time:

```
/specify "cliente agenda um horário e paga o sinal via Pix"
/clarify
/plan
/tasks
/analyze
/team
```

**5. Aprove a escalação.** O Tech Lead mostra quem joga, em que ordem e quem ficou de fora. Só começa depois do seu ok.

**6. Acompanhe.** A execução segue ataque → meio-campo → defesa → correção (no máximo 2 rodadas). Ele só para antes se houver uma decisão sua a tomar.

**7. Libere você.** O time termina em `specs/NNN-<slug>/release.md`, com a recomendação, o que não foi verificado, os comandos de deploy e como voltar atrás. Leia, decida e rode os comandos no seu terminal.

#### Antes da spec: o Product Manager

O `/product` é para pensar, não para construir. Ele avalia, pesquisa concorrente e preço, tenta derrubar a ideia e recomenda. A decisão é sua.

```
/product avalie: app de orçamento para oficinas pequenas
/product traga ideias novas para este produto
/product repense a tela de relatórios, quase ninguém usa
/product repense a ideia de estoque que descartamos
/product priorize o backlog
```

Ele guarda a memória em `product/`: `backlog.md` tem todas as ideias, inclusive as descartadas com o motivo, `ideas/` tem uma página por ideia avaliada e `decisions/` tem o que você decidiu. Ideia aprovada sai com o texto pronto para o `/specify`.

Para uma conversa mais longa, abra a sessão já com ele: `claude --agent product-manager`. Para ideias que ainda não têm projeto, crie um repositório só para isso a partir do template.

As skills que ele usa já vinham no kit: `idea-validator`, `grilling` e o pacote `pm-skills`.

#### Qual comando usar

| Situação | Use |
|---|---|
| Ideia nova, dúvida de escopo ou do que fazer primeiro | `/product` |
| Feature com várias camadas (banco, API, tela) | `/team` |
| Só uma parte da feature | `/team só até T010` |
| Feature pequena, de uma camada só | `/implement`, depois `/team review` |
| Revisar o que você mesmo codou, antes do PR | `/team review` (não precisa de spec) |
| Investigar um bug relatado | `@agent-support o cliente paga e o pedido continua pendente` |
| Uma opinião só, em qualquer sessão | `@agent-appsec revise o login` |

O `/team` abre várias sessões de agente e gasta bem mais tokens que o `/implement`. Reserve para quando a feature justificar.

### O que é trava e o que é combinado

O hook `.claude/hooks/team-guard.mjs` roda antes de cada ferramenta e bloqueia:

- **Defesa**: não tem ferramenta de edição, e o Bash aceita só uma lista de comandos de leitura.
- **Product Manager**: só escreve em `product/`, e o Bash aceita só leitura.
- **Tech Lead**: só edita `specs/`, `docs/`, `design/`, `.specify/` e `CLAUDE.md`.
- **Nenhum agente** edita as próprias regras nem executa o que chega em produção: push ou merge na branch principal, tags, deploy, publish, `terraform apply`, `prisma migrate deploy` etc. Numa sessão comum, sem agente, os mesmos comandos pedem a sua confirmação.

Os limites entre os que constroem (ex.: `qa` só mexe em teste) são instrução no prompt, não trava.

**Isto evita acidente, não é um cofre.** Um agente com Bash livre ainda pode rodar um script que faça outra coisa. Mantenha as barreiras de verdade: proteção da branch principal no GitHub, `environment` com revisor obrigatório no deploy e nenhuma credencial de produção na máquina.

Requisitos: Node.js e Claude Code 2.1.295 ou mais novo. **Confie na pasta** ao abrir o projeto: em pasta não confiável o Claude Code ignora os hooks. Sem Node, o hook falha e bloqueia Bash e edição, de propósito.

Para ajustar: comandos de leitura extras vão em `READ_ONLY_COMMANDS` e novos comandos de deploy em `PRODUCTION_COMMANDS`, ambos em `team-guard.mjs`. Teste com `node --test .claude/hooks/team-guard.check.mjs`. Para trocar o modelo de um agente, edite `model:` no arquivo dele.

### Skills do time

Copiadas pelo `sync-skills.sh`. Cada agente usa as da sua área, quase todas sob demanda.

| Agente | Skills | Origem |
|---|---|---|
| `appsec` | `sentry-security-review` | getsentry/skills |
| `sre` | `slo-implementation` | wshobson/agents |
| `support` | `debugging-strategies` | wshobson/agents |
| `performance`, `dba` | `sql-optimization-patterns` | wshobson/agents |
| `dba` | `postgresql-table-design`, `database-migration` | wshobson/agents |
| `backend` | `nodejs-backend-patterns`, `api-design-principles` | wshobson/agents |
| `mobile` | `react-native-architecture` | wshobson/agents |
| `mobile`, `qa` | `flutter-apply-architecture-best-practices`, `flutter-add-widget-test` | flutter/skills (oficial) |
| `qa` | `javascript-testing-patterns`, `e2e-testing-patterns` | wshobson/agents |
| `devops` | `github-actions-templates` | wshobson/agents |
| `tech-writer` | `changelog-automation` | wshobson/agents |

`team-protocol` é do próprio kit: donos, severidade e formato de relatório que todos seguem.

## Skills incluídas

Além dos comandos do fluxo, o kit traz skills de terceiros que cobrem o que vem antes da spec (ideia, escopo, regras de negócio), as decisões difíceis no meio do caminho e boas práticas de stack. Elas entram de dois jeitos:

- **Copiadas em `.claude/skills/`** — skills soltas, sem plugin oficial. Vêm prontas no template; para atualizar a partir do repositório de origem, rode `.specify/scripts/bash/sync-skills.sh` (o commit usado fica em `.claude/skills/VENDORED.lock`, e o `LICENSE` de origem vai junto como `LICENSE.upstream`).
- **Declaradas como plugin em `.claude/settings.json`** — skills distribuídas como plugin (algumas trazem hooks, agentes e comandos). Ao abrir o projeto e confiar na pasta, o Claude Code pede para instalar os marketplaces e plugins; quem atualiza é o próprio `/plugin`.

| Skill | Autor | Como entra | Quando usar no fluxo |
|---|---|---|---|
| `grill-me` | Matt Pocock | `.claude/skills/` (+ `grilling`) | Antes do `/specify`: entrevista implacável para fechar regras de negócio, ideia e escopo. Só roda quando chamada (`/grill-me`). |
| `grill-with-docs` | Matt Pocock | `.claude/skills/` (+ `grilling`, `domain-modeling`) | Mesmas perguntas do `grill-me`, mas mantém `GLOSSARY.md` e ADRs em `docs/adr/` atualizados enquanto conversa — registros de decisão desde o primeiro dia. |
| `idea-validator` | dersi3 | `.claude/skills/` | Antes de tudo: avalia a ideia em 5 dimensões (pagamento comprovado, dor espontânea, lacuna das alternativas grátis, alcance dos compradores, tamanho do MVP) e dá o veredito BUILD / RESHAPE / SKIP (seguir / ajustar / parar) com as evidências. |
| `pm-skills` | Paweł Huryn | plugin (`phuryn/pm-skills`) | Descoberta da ideia → PRD (`pm-product-discovery`, `pm-product-strategy`, `pm-execution`), ataque às premissas do PRD (pre-mortem, red team) e, com código pronto, checagem antes do lançamento (`pm-ai-shipping`). Os outros plugins do pacote (pesquisa de mercado, analytics, go-to-market, marketing, toolkit) vêm declarados como `false`; troque para `true` se quiser. |
| `council` | 0xNyk | plugin (`0xNyk/council-of-high-intelligence`) | Decisões de arquitetura com vários lados (repositório único ou vários, lançar agora ou esperar o acabamento): `/council --triad architecture ...`, `/council --triad shipping ...`, `/council --duo ...`. Bom par do `/plan`. |
| `superpowers` | Jesse Vincent (obra) | plugin (`claude-plugins-official`) | Metodologia base: brainstorming, escrita e execução de planos, TDD, depuração sistemática, subagentes e git worktrees. No kit, os comandos SDD continuam sendo o fluxo (spec → plan → tasks); o superpowers entra como disciplina de execução, principalmente dentro do `/implement`. |
| `frontend-design` | Anthropic | plugin (`claude-plugins-official`) | Telas e componentes: evita interface com cara genérica de IA. Complementa o `/design-import`. |
| `stripe-best-practices` | Stripe (oficial) | plugin `stripe` (`claude-plugins-official`) | Pagamentos, checkout, assinaturas, webhooks e Connect. Se usar o Stripe CLI, `stripe agent setup` detecta os agentes instalados e configura tudo. |
| `vercel-react-best-practices` | Vercel | `.claude/skills/` | Projetos React/Next.js: 70 regras de performance priorizadas por impacto, usadas ao escrever ou revisar código. |
| Karpathy guidelines | Andrej Karpathy (via multica-ai) | seção "Diretrizes de comportamento" em `.specify/templates/agent-file-template.md` | Regras de comportamento do Claude no `CLAUDE.md` do projeto: pensar antes de codar, simplicidade, mudanças cirúrgicas, execução guiada por objetivo. |

Projeto sem pagamento ou sem React? Desligue o plugin `stripe` em `.claude/settings.json` e apague `.claude/skills/vercel-react-best-practices/` — skills não usadas só ocupam contexto.

## Estrutura do kit

```
.specify/
├── memory/
│   ├── constitution.md         # template da constituição do projeto (princípios)
│   ├── architecture.md         # NÃO existe até rodar /architecture — arquitetura/convenções do projeto
│   └── local-dev.md            # NÃO existe até rodar /localdev — como subir o ambiente local
├── templates/                  # templates de spec, plan, tasks, architecture, design-*, local-dev e do CLAUDE.md
└── scripts/bash/                # scripts que os slash commands chamam (inclui import-design.sh, setup-localdev.sh e sync-skills.sh)
.claude/commands/                # os 14 slash commands (/constitution, /architecture, /localdev, /design-import, /specify, ..., /product, /team, /commit, /push)
.claude/skills/                  # skills de terceiros copiadas (grill-me, grill-with-docs, idea-validator, vercel-react-best-practices...)
.claude/agents/                  # o time: tech-lead + 13 especialistas
.claude/hooks/                   # team-guard: trava de leitura da defesa e portão de produção
.claude/settings.json            # plugins do kit (superpowers, pm-skills, council, frontend-design, stripe) e o hook do time
specs/                           # onde as specs de cada feature são criadas (vazio aqui)
design/                          # NÃO existe até rodar /design-import — Design System, telas e componentes do projeto
```

## Como usar em um projeto novo

**Opção A — GitHub template**: clique em "Use this template" neste repositório no GitHub para criar um novo repositório já com essa estrutura.

**Opção B — copiar para um projeto existente**:

```bash
# dentro do projeto-alvo, com este kit clonado ao lado
cp -r /caminho/para/sdd-kit/.specify ./
cp -r /caminho/para/sdd-kit/.claude ./
[ -f .gitattributes ] || cp /caminho/para/sdd-kit/.gitattributes ./   # mantém os scripts em LF no Windows
mkdir -p specs
chmod +x .specify/scripts/bash/*.sh
```

Nos dois casos, crie o `CLAUDE.md` do projeto a partir do template, para as diretrizes de comportamento valerem desde o início (o `/plan` depois só acrescenta o bloco auto-gerado):

```bash
[ -f CLAUDE.md ] || cp .specify/templates/agent-file-template.md CLAUDE.md
```

Se o projeto já tinha um `.claude/settings.json`, junte as chaves `extraKnownMarketplaces`, `enabledPlugins` e `hooks` do kit nele em vez de sobrescrever.

Depois, dentro de uma sessão do Claude Code no projeto:

```
/product              # opcional: avaliar, comparar e recortar a ideia com o Product Manager
/idea-validator       # opcional: vale a pena construir? (seguir / ajustar / parar)
/grill-with-docs      # opcional: fecha regras de negócio e escopo, já com glossário e ADRs
/constitution         # defina os princípios do projeto (uma vez, no início)
/architecture         # detecta ou define a arquitetura/convenções (uma vez, no início)
/localdev             # opcional: prepara o ambiente para rodar/testar localmente
/design-import ~/Downloads/<export do Claude Design>   # opcional: importa e documenta o design
/specify "descrição da primeira feature em linguagem natural"
/clarify              # se a spec tiver ambiguidades
/plan
/tasks
/analyze              # opcional, antes de implementar
/implement            # ou /team, para executar com o time de agentes
/commit               # empacota o que foi feito
/push                 # envia para o remoto
```

## Pré-requisitos

- `git`
- `bash` (os scripts em `.specify/scripts/bash/` usam apenas bash/coreutils padrão)
- Claude Code
- Node.js (para o hook do time de agentes)
- Opcional: [Stripe CLI](https://docs.stripe.com/stripe-cli), se o projeto usar Stripe

## Por que sem CLI/bootstrap script

O spec-kit original tem uma CLI Python (`specify init`) para automatizar a cópia da estrutura. Este kit, por ser de uso pessoal e via GitHub template, dispensa esse passo: "Use this template" (ou um `cp -r` manual) já resolve, sem mais uma ferramenta pra manter atualizada.

## Licença

MIT — veja [LICENSE](LICENSE).
