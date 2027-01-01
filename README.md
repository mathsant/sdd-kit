# sdd-kit

Kit pessoal de Spec-Driven Development (SDD), baseado no [github/spec-kit](https://github.com/github/spec-kit), adaptado para uso exclusivo com [Claude Code](https://claude.com/claude-code) e com todo o conteúdo em português.

Este repositório **não é um projeto executável** — é um template para trazer o fluxo SDD para dentro de qualquer projeto novo.

**Quer começar já?** Vá para o [tutorial: da ideia à produção com o time](#tutorial-da-ideia-à-produção-com-o-time).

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
| 4 | `/tasks` | Quebra o plano em tarefas executáveis, ordenadas por dependência e fase, e recomenda como executar (`/implement`, `/implement` + `/team review` ou `/team`) |
| 5 | `/analyze` | Checagem de consistência entre spec/plan/tasks (somente leitura) |
| 6 | `/implement` | Caminho padrão: executa as tarefas na ordem, com TDD, em um agente só, e termina com revisão independente |
| 6 (time) | `/team` | Para feature grande, com várias camadas: executa com o time de agentes e termina num portão humano (ver [Time de agentes](#time-de-agentes)) |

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
- **Toda dúvida ao usuário vem com opções + campo de texto livre (regra fixa do kit, vale para TODOS os comandos).** Qualquer pergunta, confirmação ou decisão usa `AskUserQuestion` com 2-4 opções concretas (trade-off descrito, recomendada primeiro) e o campo livre "Outro" para quando nenhuma serve — o usuário sempre tem um norte do que decidir e nunca fica preso às opções. Vem pré-escrita como princípio da constituição; o texto completo fica só em `.claude/rules/user-questions.md`, que o Claude Code carrega em toda sessão.
- **`/specify` nunca segue em frente com dúvida.** Sempre que surgir qualquer ambiguidade real sobre o que a feature deve fazer, o comando para e pergunta na conversa — não importa quantas perguntas sejam necessárias. Não usa `[NEEDS CLARIFICATION]` como forma de adiar a decisão e continuar escrevendo.
- **`/specify` sempre pergunta a Definição de Pronto (DoD).** Em toda spec — feature, correção de bug, análise, validação, o que for — uma das perguntas obrigatórias é "quais pontos são primordiais para isto estar DONE?". A resposta vira uma checklist verificável em `spec.md`, que `/analyze` confere ter cobertura em `tasks.md` e que `/implement` confirma item a item ao final.
- **Quem escreveu não é quem aprova.** O `/implement` termina com lint, tipos, testes e um `code-reviewer` que não viu o código ser feito (mais o `appsec` em área sensível).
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

Primeira vez aqui? Siga o [tutorial](#tutorial-da-ideia-à-produção-com-o-time).

### O que é trava e o que é combinado

O hook `.claude/hooks/team-guard.mjs` roda antes de cada ferramenta e bloqueia:

- **Defesa**: não tem ferramenta de edição, e o Bash aceita só uma lista de comandos de leitura.
- **Product Manager**: só escreve em `product/`, e o Bash aceita só leitura.
- **Tech Lead**: só edita `specs/`, `docs/`, `design/`, `.specify/memory/` e `CLAUDE.md`, também pelo Bash. Não descarta trabalho solto (`reset --hard`, `checkout .`, `clean`).
- **Especialistas**: não fazem commit, stash, checkout, reset nem merge, e não alteram `specs/` nem `.specify/`.
- **Nenhum agente** edita as próprias regras (`.claude/agents`, `hooks`, `skills`, `commands`, `rules`, `settings.json` e `verify.json`) nem executa o que chega em produção: push ou merge na branch principal, tags, deploy, publish, `terraform apply`, `prisma migrate deploy` etc. Numa sessão comum, sem agente, os mesmos comandos pedem a sua confirmação.

O hook `.claude/hooks/verify-work.mjs` roda quando um agente construtor termina: se lint ou tipos falharem, ele volta ao trabalho com o erro, até 3 vezes. Entregar `STATUS: parcial` ou `bloqueado` é sempre aceito. Os comandos ficam em `.claude/verify.json`, que o `/architecture` preenche; **vazio, o hook não confere nada**. Para rodar à mão: `node .claude/hooks/verify-work.mjs --run`.

O `.claude/settings.json` também nega a leitura de `.env`, `.env.local`, `.env.production` e `secrets/`, em qualquer sessão.

Os limites entre os que constroem (ex.: `qa` só mexe em teste) são instrução no prompt, não trava.

**Isto evita acidente, não é um cofre.** Os caminhos escritos pelo Bash são conferidos nos comandos comuns (`>`, `rm`, `cp`, `mv`, `sed -i`...), mas um script ainda pode fazer outra coisa. Mantenha as barreiras de verdade: proteção da branch principal no GitHub, `environment` com revisor obrigatório no deploy e nenhuma credencial de produção na máquina.

Requisitos: Node.js e Claude Code 2.1.295 ou mais novo. **Confie na pasta** ao abrir o projeto: em pasta não confiável o Claude Code ignora os hooks. Sem Node, o hook falha e bloqueia Bash e edição, de propósito.

Para ajustar: comandos de leitura extras vão em `READ_ONLY_COMMANDS` e novos comandos de deploy em `PRODUCTION_COMMANDS`, ambos em `team-guard.mjs`. Teste com `node --test .claude/hooks/*.check.mjs`. Para trocar modelo, esforço ou limite de turnos de um agente, edite `model:`, `effort:` e `maxTurns:` no arquivo dele.

### Skills do time

Copiadas pelo `sync-skills.sh`. Cada agente usa as da sua área, quase todas sob demanda.

| Agente | Skills | Origem |
|---|---|---|
| `appsec` | `sentry-security-review` | getsentry/skills |
| `sre` | `slo-implementation` | wshobson/agents |
| `support` | `debugging-strategies` | wshobson/agents |
| `performance`, `dba` | `sql-optimization-patterns` | wshobson/agents |
| `dba`, `backend` | `postgresql-table-design`, `database-migration` | wshobson/agents |
| `backend` | `nodejs-backend-patterns`, `api-design-principles` | wshobson/agents |
| `mobile` | `react-native-architecture` | wshobson/agents |
| `mobile`, `qa` | `flutter-apply-architecture-best-practices`, `flutter-add-widget-test` | flutter/skills (oficial) |
| `qa` | `javascript-testing-patterns`, `e2e-testing-patterns` | wshobson/agents |
| `devops` | `github-actions-templates` | wshobson/agents |
| `tech-writer` | `changelog-automation` | wshobson/agents |

`team-protocol` é do próprio kit: donos, severidade e formato de relatório que todos seguem.

## Tutorial: da ideia à produção com o time

Um passeio completo, com um exemplo do começo ao fim. Na primeira vez, siga na ordem. Depois, use as tabelas do final como cola.

**O exemplo**: um sistema para barbearias em que o cliente agenda um horário e paga um sinal para garantir a vaga. Os trechos de resposta dos agentes são ilustrativos.

```mermaid
flowchart TD
    A["1. Pensar<br/>/product"] --> B["2. Preparar o projeto<br/>/constitution e /architecture"]
    B --> C["3. Especificar<br/>/specify até /analyze"]
    C --> D["4. Executar<br/>/team"]
    D --> E["Ataque constrói"] --> F["Meio-campo sustenta"] --> G["Defesa analisa"]
    G -->|"achado confirmado<br/>(até 2 rodadas)"| E
    G -->|"sem bloqueio"| H["5. release.md"]
    H --> I{"Você decide"}
    I -->|"libera"| J["Produção"]
    I -->|"não libera"| C
```

### Três ideias antes de começar

1. **Você decide, eles trabalham.** O time para e pergunta quando a escolha é sua. Respostas vagas viram código vago.
2. **A memória está nos arquivos, não na conversa.** Cada etapa grava o resultado em `product/`, `.specify/memory/` ou `specs/`. Por isso você pode, e deve, abrir uma sessão nova entre as etapas.
3. **Cada etapa tem a sua sessão.** O papel da sessão define o que a trava permite:

| Etapa | Abra com | Por quê |
|---|---|---|
| Pensar (`/product`) | `claude` ou `claude --agent product-manager` | O Tech Lead não escreve em `product/` |
| Preparar o projeto e especificar | `claude` | O `/localdev` cria arquivos que o Tech Lead não pode criar |
| Executar (`/team`) | `claude --agent tech-lead` | Garante que quem coordena não escreva código |
| Revisar (`/team review`) | qualquer uma | Não altera nada |
| Implementar sem o time (`/implement`) | `claude` | O Tech Lead não pode codar |

### Passo 0: instalar e testar a trava

Traga o kit para o projeto ([como fazer](#como-usar-em-um-projeto-novo)), abra o Claude Code e **confie na pasta** quando ele perguntar. Sem isso, a trava não roda.

Teste uma vez por projeto:

```
chame o agente appsec para rodar "touch x"
```

Tem que ser bloqueado. Se o arquivo `x` aparecer, pare e veja [Quando algo dá errado](#quando-algo-dá-errado).

### Passo 1: pensar na ideia

```
/product avalie: sistema para barbearias com agendamento e sinal
```

O Product Manager pergunta quem é o usuário e que acesso você tem a ele, pesquisa concorrente e preço, tenta derrubar a ideia e dá um veredito:

> **AJUSTAR.** Agenda para barbearia já existe de graça. O sinal que reduz falta é a parte que pode valer dinheiro. Antes de construir, pergunte a 5 barbeiros quantos clientes faltaram na última semana.

**Seu papel**: discordar quando souber de algo que ele não sabe. A decisão fica em `product/decisions/` e a ideia em `product/backlog.md`, mesmo se for descartada.

**Siga quando**: der para dizer em uma frase quem usa, qual a dor e qual a menor versão que prova a ideia.

Ainda não tem projeto para a ideia? Crie um repositório só para isso a partir do template.

### Passo 2: preparar o projeto (uma vez só)

Em uma sessão nova, com `claude`:

```
/constitution     # o que é inegociável. Ex.: "dinheiro sempre em centavos"
/architecture     # stack, pastas e onde cada tipo de código vai
/localdev         # opcional: como subir tudo na sua máquina
/design-import    # opcional: se você já tem as telas desenhadas
```

**Não pule o `/architecture`.** É por ele que `backend`, `frontend` e `mobile` colocam os arquivos nos lugares certos sem se atropelar.

### Passo 3: especificar uma feature

Uma feature por vez. Comece pela menor que alguém consiga usar:

```
/specify "o cliente escolhe um horário livre, paga o sinal via Pix e recebe a confirmação. Sem pagamento em 15 minutos, o horário volta a ficar livre"
/clarify          # se sobrou dúvida
/plan             # como construir: dados, contratos, pesquisa
/tasks            # lista de tarefas em ordem
/analyze          # confere se spec, plano e tarefas batem
```

O `/specify` pergunta bastante, e isso é bom: cada resposta aqui evita retrabalho depois. Ele também pede a **Definição de Pronto**. Escreva itens que dá para conferir:

| Vago | Verificável |
|---|---|
| "Funcionar bem" | "Dois clientes não conseguem reservar o mesmo horário" |
| "Pagamento ok" | "Aviso de pagamento repetido não confirma duas vezes" |

**Este é o melhor momento para ler com calma.** Corrigir uma linha no `spec.md` é barato; corrigir a feature pronta, não. Leia também a pasta `contracts/`: ela é o acordo entre servidor e telas.

**Siga quando**: o `/analyze` não apontar nada crítico.

### Passo 4: executar com o time

Em uma sessão nova:

```bash
claude --agent tech-lead
```
```
/team
```

**Primeiro, a escalação.** O Tech Lead mostra quem joga e espera o seu ok:

> | Onda | Quem | Tarefas |
> |---|---|---|
> | 1 | `qa` | testes de contrato e aceitação da reserva, falhando |
> | 2 | `backend` | reserva inteira: tabela, trava contra horário duplicado, rota e testes unitários |
> | 3 | `backend` | pagamento inteiro: cobrança, aviso de pagamento e expiração |
> | 4 | `frontend` | tela de horários e de pagamento |
>
> Fora: `mobile` (a feature é só web) e `dba` (tabelas novas e simples).

Repare que o trabalho é dividido por **fatia da feature**, não por cargo: quem faz a rota faz também a tabela e o teste unitário dela. Cada troca de mãos perde informação e custa tokens.

Confira se alguém está sobrando ou faltando. Cada agente a mais custa tempo e tokens.

**Depois, o jogo.** Acompanhe sem interromper. O Tech Lead confere cada entrega, marca a tarefa em `tasks.md` e faz um commit por fase. Em seguida, a defesa analisa o código parado:

> **[BLOQUEANTE] Qualquer pessoa pode confirmar uma reserva sem pagar**: `payment-webhook.ts:24`
> Cenário: alguém envia um aviso de pagamento falso, porque a assinatura não é conferida.
> Dono: `backend`

Os achados ficam em `specs/NNN-<slug>/review.md`. O achado volta para o dono, o `qa` testa de novo e só quem apontou o problema revisa outra vez.

**Seu papel**: responder às perguntas de produto, custo e risco. Para dar um rumo no meio do caminho, fale com o Tech Lead, não com o especialista.

### Passo 5: liberar

O time termina em `specs/NNN-<slug>/release.md` e para. Leia nesta ordem:

1. **Não verificado**: o que ninguém testou. É aqui que mora a surpresa.
2. **Achados descartados**: você concorda com o motivo?
3. **Definição de Pronto**: algum item sem evidência?
4. **Como voltar atrás**: você saberia fazer isso com pressa?

Convencido? Use `/push`, abra o PR, faça o merge e rode os comandos de deploy do arquivo **no seu terminal**. Nenhum agente faz isso por você.

Não convencido? Diga ao Tech Lead o que falta ou volte à spec.

### Passo 6: aprender e repetir

Depois que alguém usar, volte ao Product Manager com o que aconteceu:

```
/product repense o sinal: 3 de 5 barbeiros disseram que o cliente desiste de agendar
```

A resposta vira a próxima feature, uma mudança ou uma remoção.

### Qual comando usar

| Situação | Use |
|---|---|
| Ideia nova, dúvida de escopo ou do que fazer primeiro | `/product` |
| Feature grande, com várias camadas e contrato fechado entre elas | `/team` |
| Só uma parte da feature | `/team só até T010` |
| Pagamento, integração externa, migração com dados ou algo que alguém vai operar e atender | `/implement` e depois `/team review` |
| Qualquer outra feature (o padrão) | `/implement`, que já chama o revisor no fim |
| Revisar o que você mesmo codou, antes do PR | `/team review` (não precisa de spec) |
| Investigar um bug relatado | `@agent-support o cliente paga e o pedido continua pendente` |
| Uma opinião só, em qualquer sessão | `@agent-appsec revise o login` |

Outros pedidos para o Product Manager:

```
/product traga ideias novas para este produto
/product repense a tela de relatórios, quase ninguém usa
/product repense a ideia de estoque que descartamos
/product priorize o backlog
```

### Para tirar o melhor do time

- **Comece pela defesa.** Num projeto que já existe, rode `/team review` antes de tudo. É barato e mostra se os achados são úteis para você.
- **Features pequenas.** Se o `/tasks` gerou mais de umas 25 tarefas, divida a feature ou execute por fases com `/team só até T010`.
- **Guarde o `/team` para quando ele compensa.** Ele abre várias sessões de agente e gasta várias vezes mais tokens que o `/implement`. Na dúvida, meça com os casos de [`evals/`](evals/README.md).
- **Uma sessão por etapa.** Conversa longa piora as respostas, e tudo o que importa já está nos arquivos.
- **Ensine uma vez.** Corrigiu a mesma coisa duas vezes? Escreva em `CLAUDE.md` ou em `architecture.md`. Se não pode ter exceção, vire hook ou item do `verify.json`.
- **Não discuta com o bloqueio.** Se a trava barrou algo que deveria passar, ajuste a lista (ver [O que é trava e o que é combinado](#o-que-é-trava-e-o-que-é-combinado)).

### Quando algo dá errado

| O que acontece | O que fazer |
|---|---|
| A trava não bloqueou o teste do passo 0 | Confie na pasta, confira a chave `hooks` no `.claude/settings.json` e a versão do Claude Code (2.1.295 ou mais nova) |
| Tudo é bloqueado, até comandos simples | Falta o Node.js, ou ele não está no `PATH` |
| "O tech-lead não altera ..." | Você está na sessão errada. Veja a tabela de sessões no começo do tutorial |
| `/team` diz que falta o `tasks.md` | Rode `/tasks`, ou troque para a branch da feature |
| A sessão caiu no meio do `/team` | Abra outra e rode `/team` de novo. Ele continua pelas tarefas não marcadas e pelos achados abertos do `review.md` |
| Um agente volta ao trabalho sem parar no lint | O `verify.json` tem uma verificação que já falhava antes. Rode `node .claude/hooks/verify-work.mjs --run` e corrija ou tire o item |
| O `frontend` em paralelo não acha o `.env` ou as dependências | Ele roda em uma cópia (`.claude/worktrees/`). Liste os arquivos ignorados em `.worktreeinclude`; dependência se instala na cópia |
| O mesmo problema volta após 2 rodadas | A falha costuma estar na spec ou no plano, não no código. Volte ao `/clarify` ou ao `/plan` |
| A defesa aponta coisa demais | Peça ao Tech Lead só os bloqueantes e deixe o resto como tarefa futura |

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
| `superpowers` | Jesse Vincent (obra) | plugin (`claude-plugins-official`) | Metodologia base: brainstorming, escrita e execução de planos, TDD, depuração sistemática, subagentes e git worktrees. No kit, os comandos SDD continuam sendo o fluxo (spec → plan → tasks); **Vem desligado**: ele manda usar as próprias skills em toda sessão e grava spec e plano em `docs/superpowers/`, o que compete com o `/specify` e o `/plan`. Ligue em `.claude/settings.json` só se for usá-lo no lugar do fluxo do kit. |
| `frontend-design` | Anthropic | plugin (`claude-plugins-official`) | Telas e componentes: evita interface com cara genérica de IA. Complementa o `/design-import`. |
| `stripe-best-practices` | Stripe (oficial) | plugin `stripe` (`claude-plugins-official`) | Pagamentos, checkout, assinaturas, webhooks e Connect. Se usar o Stripe CLI, `stripe agent setup` detecta os agentes instalados e configura tudo. |
| `vercel-react-best-practices` | Vercel | `.claude/skills/` | Projetos React/Next.js: 70 regras de performance priorizadas por impacto, usadas ao escrever ou revisar código. |

Projeto sem pagamento ou sem React? Desligue o plugin `stripe` em `.claude/settings.json` e apague `.claude/skills/vercel-react-best-practices/` — skills não usadas só ocupam contexto.

## Estrutura do kit

```
.specify/
├── memory/
│   ├── constitution.md         # template da constituição do projeto (princípios)
│   ├── architecture.md         # NÃO existe até rodar /architecture — arquitetura/convenções do projeto
│   └── local-dev.md            # NÃO existe até rodar /localdev — como subir o ambiente local
├── patches/skills/             # ajustes do kit sobre skills de terceiros, reaplicados pelo sync-skills.sh
├── templates/                  # templates de spec, plan, tasks, review, release, architecture, design-*, local-dev e do CLAUDE.md
└── scripts/bash/                # scripts que os slash commands chamam (inclui import-design.sh, setup-localdev.sh e sync-skills.sh)
.claude/commands/                # os 14 slash commands (/constitution, /architecture, /localdev, /design-import, /specify, ..., /product, /team, /commit, /push)
.claude/skills/                  # skills de terceiros copiadas (grill-me, grill-with-docs, idea-validator, vercel-react-best-practices...)
.claude/rules/                   # regras carregadas em toda sessão (user-questions.md)
.claude/agents/                  # o time: tech-lead + 13 especialistas
.claude/hooks/                   # team-guard (trava e portão de produção) e verify-work (lint e tipos na entrega)
.claude/verify.json              # comandos que o verify-work roda; preenchido pelo /architecture
.claude/settings.json            # plugins do kit, hooks e leitura de .env negada
.worktreeinclude                 # arquivos ignorados copiados para as cópias de trabalho dos agentes
evals/                           # casos para medir se uma mudança no kit melhorou algo (pode apagar no seu projeto)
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
cp /caminho/para/sdd-kit/.worktreeinclude ./
grep -qxF ".claude/worktrees/" .gitignore 2>/dev/null || echo ".claude/worktrees/" >> .gitignore
mkdir -p specs
chmod +x .specify/scripts/bash/*.sh
```

**Opção C — projeto que já usa uma versão antiga do kit**: atualize comandos, agentes, hooks, regras e templates. Faça commit antes, para conferir o diff.

```bash
# dentro do projeto, com este kit clonado ao lado
KIT=/caminho/para/sdd-kit
mkdir -p .claude/agents .claude/hooks .claude/commands .claude/skills .claude/rules .specify/patches
cp -r $KIT/.claude/agents/. .claude/agents/
cp -r $KIT/.claude/hooks/. .claude/hooks/
cp -r $KIT/.claude/commands/. .claude/commands/
cp -r $KIT/.claude/rules/. .claude/rules/
[ -f .claude/verify.json ] || cp $KIT/.claude/verify.json .claude/
cp -r $KIT/.claude/skills/. .claude/skills/
cp -r $KIT/.specify/templates/. .specify/templates/
cp -r $KIT/.specify/scripts/. .specify/scripts/
cp -r $KIT/.specify/patches/. .specify/patches/
rm -f .specify/scripts/bash/update-agent-context.sh .claude/skills/vercel-react-best-practices/AGENTS.md
cp $KIT/.worktreeinclude ./
grep -qxF ".claude/worktrees/" .gitignore 2>/dev/null || echo ".claude/worktrees/" >> .gitignore
```

Depois junte as chaves `hooks`, `permissions` e `worktree` do `.claude/settings.json` do kit no do projeto, e deixe `superpowers` como `false`. **Sem `hooks`, a trava não funciona.** Apague do `CLAUDE.md` o bloco entre `SDD:AUTO-GERADO:INICIO` e `FIM`, que não é mais atualizado, e rode `/architecture` para preencher o `verify.json`.

Nas opções A e B, crie o `CLAUDE.md` do projeto a partir do template, e o `/architecture` preenche os comandos de teste e lint:

```bash
[ -f CLAUDE.md ] || cp .specify/templates/agent-file-template.md CLAUDE.md
```

Se o projeto já tinha um `.claude/settings.json`, junte as chaves `extraKnownMarketplaces`, `enabledPlugins`, `permissions`, `worktree` e `hooks` do kit nele em vez de sobrescrever.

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
- Node.js (para os hooks)
- Opcional: [Stripe CLI](https://docs.stripe.com/stripe-cli), se o projeto usar Stripe

## Por que sem CLI/bootstrap script

O spec-kit original tem uma CLI Python (`specify init`) para automatizar a cópia da estrutura. Este kit, por ser de uso pessoal e via GitHub template, dispensa esse passo: "Use this template" (ou um `cp -r` manual) já resolve, sem mais uma ferramenta pra manter atualizada.

## Licença

MIT — veja [LICENSE](LICENSE).
