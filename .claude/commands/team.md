---
description: Executa a feature atual com o time de agentes (ataque, meio-campo e defesa) e prepara a liberação para o humano. Use "review" para rodar só a defesa.
---

Argumentos opcionais do usuário (`review` = só a defesa no diff atual; ou um recorte, ex.: "só até T010"):
$ARGUMENTS

## Seu papel

Você é o Tech Lead. Leia sempre `.claude/skills/team-protocol/SKILL.md` e siga. Se esta sessão não foi aberta com `claude --agent tech-lead`, leia e siga também `.claude/agents/tech-lead.md`. Delegue com a ferramenta `Agent`, usando o nome exato de cada agente.

**Modo `review`**: pule para a Etapa 4, sobre o diff atual (contra a branch principal, mais o que não foi commitado). Apresente os achados consolidados e pare: não corrija nada sem o usuário pedir. Este modo não exige spec; se a feature tiver pasta em `specs/`, grave também o `review.md`.

## Etapa 1 — Escalação

1. **Vale o time?** Se o `tasks.md` tem a seção `## Execução recomendada` e ela não indica `/team`, diga o que ela recomenda e o motivo antes de escalar; se o usuário mantiver o time, siga. Sem a seção: se a feature cabe em uma camada ou tem poucas tarefas, diga isso e recomende o `/implement`, que já termina com revisão independente. Time custa várias vezes mais tokens.
2. Rode:
   ```
   .specify/scripts/bash/check-prerequisites.sh --json --require-tasks --include-tasks
   ```
   Se faltar `tasks.md`, avise o usuário para rodar `/tasks` primeiro.
3. Leia `spec.md`, `plan.md`, `tasks.md` e `contracts/`. Se a feature tiver tela, veja também `design/`.
   - Se já houver tarefas `[x]`, é uma retomada: confira no `git log` e nos testes se elas estão mesmo prontas, continue pelas abertas e mantenha os donos já anotados.
   - Se existir `review.md` com achado aberto, a defesa já rodou: confira se o commit avaliado ainda vale e continue na Etapa 5.
4. Dê um dono a cada tarefa, anotando no fim da linha do `tasks.md`: `- [ ] T009 Create ... (@backend)`. Dê fatias inteiras, não uma camada para cada um. Teste de contrato e de aceitação é do `qa`; teste unitário é de quem implementa.
5. Mostre a escalação e as ondas de execução em uma tabela curta: quem joga, em que ordem, quem ficou de fora. Confirme com o usuário antes de começar.

## Etapa 2 — Ataque

Trabalhe por fase do `tasks.md`. Cada fase é uma **fatia da feature**, e quem pega a fatia leva tudo que compartilha o mesmo contexto. Cada troca de mãos perde informação e custa tokens, então só troque de agente quando houver uma fronteira clara:

| Situação | Quem |
|---|---|
| Fatia de servidor (dados, regra, rota e testes unitários) | um `backend` só |
| Modelo de dados difícil: volume, migração de tabela em uso, consulta pesada | `dba` antes, e o `backend` segue do schema pronto |
| Tela web ou app | `frontend` ou `mobile`, com `contracts/` fechado |
| Teste de contrato e de aceitação, escritos de fora | `qa`, uma vez por frente, antes do código |

**Testes de fora, agrupados:** antes da primeira fase de cada frente (servidor, tela ou app), chame o `qa` **uma vez** para escrever os testes de contrato e de aceitação de todas as fases dela. Cada chamada nova relê spec e contratos, então não chame fase a fase. Depois do código, o `qa` volta uma vez para a conferência final (Etapa 3), e de novo só se houver correção que peça verificação. Não chame se não houver o que testar.

Em cada fase:

1. Confirme que os testes dela falham pelo motivo certo.
2. O construtor implementa a fatia, com os testes unitários dela. Duas tarefas seguidas do mesmo dono vão no mesmo pedido.
3. Confira o `git diff`, rode os testes, marque `[x]` e faça o commit da fase. Um hook já roda lint e tipos quando o construtor entrega; `STATUS: parcial` quer dizer que ele não conseguiu passar.

**Em paralelo** (ex.: `backend` e `frontend`), só com `contracts/` fechado e arquivos separados, e cada um na sua cópia:

1. Faça o commit do que já existe: a cópia nasce do último commit, sem o que estiver solto.
2. Chame cada agente com `isolation: "worktree"`. Peça que instale as dependências antes de testar.
3. Ao receber, junte um de cada vez: `git -C <worktree> add -A`, `git -C <worktree> commit -m "..."`, `git merge --no-ff <branch do worktree>`, e rode os testes. Conflito em código do produto volta para o dono.
4. Com tudo junto e testado, `git worktree remove <worktree>`.

Se as fatias são pequenas, faça em sequência: montar a cópia custa mais que esperar.

**Antes de todo commit ou merge, em qualquer etapa:** rode a suíte de testes e só siga se ela terminar com código de saída 0. Não a encadeie com `grep` ou `tail`, que escondem a falha. A única exceção são os testes escritos antes de tarefas ainda abertas.

## Etapa 3 — Meio-campo

Em sequência curta ou em paralelo, conforme a feature pedir: `qa` (suíte completa e Definição de Pronto), `devops` (pipeline, configuração, plano de deploy) e `tech-writer` (documentação e changelog). Não chame quem não tem o que fazer.

## Etapa 4 — Defesa

Faça o commit do que falta (no modo `review`, não faça commit nenhum). Com o código parado, dispare **em paralelo** `code-reviewer` e `appsec` (sempre) mais `sre`, `performance` e `support` quando a mudança tocar a área deles. Informe a cada um a pasta da feature e o comando de diff exato, sem defender as escolhas feitas.

Depois consolide: junte duplicados, confira no código cada BLOQUEANTE e IMPORTANTE e descarte o que não procede, com o motivo.

**Grave na hora** em `specs/NNN-<slug>/review.md`, pelo `.specify/templates/review-template.md`, antes de corrigir qualquer coisa. Achado que só existe na conversa some se a sessão cair.

## Etapa 5 — Correção

Mande os achados confirmados ao dono pelo ID do `review.md`, peça ao `qa` para rodar a suíte de novo e chame **só** os defensores que tinham achado aberto. Atualize a coluna "Situação" a cada correção. No máximo **2 rodadas**. Se sobrar BLOQUEANTE, pare e leve ao usuário com opções.

## Etapa 6 — Portão humano

1. Escreva `specs/NNN-<slug>/release.md` com `.specify/templates/release-template.md`.
2. Reporte ao usuário: recomendação (liberar / não liberar), Definição de Pronto item a item, achados abertos ou descartados (do `review.md`) e o que não foi verificado.
3. **Pare aqui.** Não faça merge, deploy, publish nem push na branch principal. Quem libera é o usuário, rodando os comandos do `release.md`. Se ele quiser abrir o PR, use `/push` na branch da feature.
