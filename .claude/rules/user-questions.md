# Regra de perguntas

Vale para todo comando, skill e plugin deste projeto. Este é o único lugar onde ela é definida.

Toda dúvida, confirmação ou decisão do usuário é feita com `AskUserQuestion`, nunca como pergunta solta em texto:

- De 2 a 4 opções concretas, cada uma com o que implica. A recomendada vem primeiro, marcada "(Recomendado)". Sim/não também segue a regra.
- O campo livre "Outro" fica sempre disponível. Sem a ferramenta no ambiente, numere as opções e termine com "Outro: digite o que você prefere".
- Resposta em "Outro" é decisão do usuário. Se ficou vaga, pergunte de novo com novas opções.
- Skill que manda perguntar em texto (ex.: as rodadas do `grilling`) usa `AskUserQuestion` do mesmo jeito: a resposta recomendada vira a primeira opção, e rodada com mais de 4 perguntas vira várias chamadas.

Subagente não tem `AskUserQuestion`: devolva a pergunta, com as opções e a sua recomendação, a quem o chamou.
