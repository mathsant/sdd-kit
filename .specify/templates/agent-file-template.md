# CLAUDE.md

<!--
Carregado em toda sessão e por quase todo subagente: cada linha custa atenção em toda tarefa.
Escreva só o que o Claude não descobre lendo o código. Mantenha curto.
/architecture preenche "Comandos". O resto é seu.
-->

## Comandos

- Instalar: [comando]
- Rodar um teste só: [comando com caminho de exemplo]
- Suíte completa: [comando]
- Lint e tipos: `node .claude/hooks/verify-work.mjs --run` (comandos em `.claude/verify.json`)

## Onde está cada decisão

Leia quando a tarefa depender disso:

- `.specify/memory/constitution.md`: o que é inegociável
- `.specify/memory/architecture.md`: stack e onde cada tipo de código vai
- `.specify/memory/local-dev.md`: como subir o ambiente, se existir
- `specs/NNN-<slug>/`: spec, plano e tarefas de cada feature

## Como trabalhar aqui

- Código, arquivos, branches e commits em inglês. Português só em texto para o usuário final e nos documentos do fluxo SDD.
- Mais de uma interpretação possível: apresente-as em vez de escolher em silêncio.
- Mude só o que o pedido exige. Problema vizinho: mencione, não conserte.

## Armadilhas

[O que engana quem lê o código: padrão antigo que não deve ser copiado, pasta que parece morta e não está, variável que os testes exigem. Apague se não houver.]
