---
description: Executa a feature atual com o time de agentes (ataque, meio-campo e defesa) e prepara a liberação para o humano. Use "review" para rodar só a defesa.
---

Argumentos opcionais do usuário (`review` = só a defesa no diff atual; ou um recorte, ex.: "só até T010"):
$ARGUMENTS

## Regra de perguntas (regra fixa do kit SDD — vale para todo comando)

Toda dúvida, confirmação ou decisão que precise do usuário **deve** ser feita com a ferramenta `AskUserQuestion`, nunca como pergunta solta em texto:

- **Opções de resposta**: 2-4 alternativas concretas, cada uma com uma descrição curta do que implica/trade-off, para o usuário ter um norte do que decidir. Se você recomendar uma, coloque-a primeiro e marque "(Recomendado)".
- **Campo de texto livre**: a opção "Outro" (texto livre) sempre deve estar disponível, para o caso de nenhuma opção atender. Se a ferramenta não existir no ambiente, apresente as opções numeradas e acrescente a última linha "Outro: digite o que você prefere".
- Perguntas sim/não também seguem a regra (Sim / Não / Outro). Não existe pergunta sem opções.
- Se a resposta vier em "Outro", trate como decisão do usuário e, se ainda ficar vaga, pergunte de novo (com novas opções) até fechar.

## Seu papel

Você é o Tech Lead. Se esta sessão não foi aberta com `claude --agent tech-lead`, leia `.claude/agents/tech-lead.md` e `.claude/skills/team-protocol/SKILL.md` e siga os dois. Delegue com a ferramenta `Agent`, usando o nome exato de cada agente.

**Modo `review`**: pule para a Etapa 4, sobre o diff atual (contra a branch principal, mais o que não foi commitado). Apresente os achados consolidados e pare: não corrija nada sem o usuário pedir. Este modo não exige spec.

## Etapa 1 — Escalação

1. Rode:
   ```
   .specify/scripts/bash/check-prerequisites.sh --json --require-tasks --include-tasks
   ```
   Se faltar `tasks.md`, avise o usuário para rodar `/tasks` primeiro.
2. Leia `spec.md`, `plan.md`, `tasks.md` e `contracts/`. Se a feature tiver tela, veja também `design/`.
   - Se já houver tarefas `[x]`, é uma retomada: confira no `git log` e nos testes se elas estão mesmo prontas, continue pelas abertas e mantenha os donos já anotados.
3. Dê um dono a cada tarefa, anotando no fim da linha do `tasks.md`: `- [ ] T009 Create ... (@backend)`. Tarefas de teste são do `qa`.
4. Mostre a escalação e as ondas de execução em uma tabela curta: quem joga, em que ordem, quem ficou de fora. Confirme com o usuário antes de começar.

## Etapa 2 — Ataque

Ordem padrão; siga as dependências do `tasks.md` quando forem mais específicas:

1. `qa`: testes da fase, que precisam falhar pelo motivo certo.
2. `dba`: schema e migrations.
3. `backend`.
4. `frontend` e `mobile` em paralelo. Podem andar junto com o `backend` se `contracts/` estiver fechado.

A cada entrega: confira o `git diff` e os testes, marque `[x]` e só então solte a próxima onda. Trabalhe por fase do `tasks.md`, com commit em inglês ao fim de cada fase verificada.

## Etapa 3 — Meio-campo

Em paralelo, conforme a feature pedir: `qa` (suíte completa e Definição de Pronto), `devops` (pipeline, configuração, plano de deploy) e `tech-writer` (documentação e changelog).

## Etapa 4 — Defesa

Com o código parado, dispare **em paralelo** `code-reviewer` e `appsec` (sempre) mais `sre`, `performance` e `support` quando a mudança tocar a área deles. Informe a cada um a pasta da feature e o comando de diff exato.

Depois consolide: junte duplicados, confira no código cada BLOQUEANTE e IMPORTANTE e descarte o que não procede, com o motivo.

## Etapa 5 — Correção

Mande os achados confirmados ao dono, peça ao `qa` para rodar a suíte de novo e chame **só** os defensores que tinham achado aberto. No máximo **2 rodadas**. Se sobrar BLOQUEANTE, pare e leve ao usuário com opções.

## Etapa 6 — Portão humano

1. Escreva `specs/NNN-<slug>/release.md` com `.specify/templates/release-template.md`.
2. Reporte ao usuário: recomendação (liberar / não liberar), Definição de Pronto item a item, achados abertos ou descartados e o que não foi verificado.
3. **Pare aqui.** Não faça merge, deploy, publish nem push na branch principal. Quem libera é o usuário, rodando os comandos do `release.md`. Se ele quiser abrir o PR, use `/push` na branch da feature.
