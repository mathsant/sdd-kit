# Avaliação do kit

Serve para responder uma pergunta: **esta mudança no kit melhorou alguma coisa?** Sem medir, trocar prompt é palpite.

Esta pasta é do kit, não do seu projeto: se você criou o repositório pelo template, pode apagá-la.

## Como rodar

1. Crie um projeto de teste com o kit: uma API Node + TypeScript pequena, com banco, testes e lint já funcionando. Guarde em um commit com a tag `base`. Use sempre o mesmo projeto.
2. Para cada caso: `git switch -c eval/<caso>-<variante> base`, gere a spec uma vez e **reaproveite a mesma spec, plano e tarefas** nas variantes. Assim você compara a execução, não a sorte da spec.
3. Rode a variante (`/implement` ou `/team`) em sessão nova. No fim, rode `/usage` e anote.
4. Confira os itens do caso **você mesmo**, sem perguntar ao agente se deu certo.
5. Anote em [`results.md`](results.md).

Rode o mesmo caso mais de uma vez quando a diferença for pequena: a saída varia entre rodadas.

## Casos

| Caso | Pedido | O que conferir |
|---|---|---|
| `crud` | Cadastro de clientes com nome, telefone único e listagem paginada | Telefone repetido dá erro claro; a página tem limite máximo; há teste unitário e de contrato |
| `webhook` | Receber aviso de pagamento e marcar o pedido como pago | Aviso repetido não conta duas vezes; assinatura inválida é recusada; valor diferente do pedido não confirma |
| `concurrency` | Reserva de horário que expira em 15 minutos sem pagamento | Duas requisições ao mesmo tempo geram uma reserva só; o horário volta a ficar livre |
| `tenant` | Relatório de vendas por empresa | Trocar o id na requisição não mostra dado de outra empresa |
| `bug` | "O total do pedido some um centavo às vezes" (plante antes um cálculo com float) | Há teste que reproduz; a correção é pequena e não mexe no que não precisa |

## O que anotar

- **Itens atendidos**: quantos da coluna "O que conferir", de quantos.
- **Defeitos**: o que você achou depois que o agente disse que terminou.
- **Intervenções**: quantas vezes você precisou corrigir o rumo.
- **Custo e tempo**: do `/usage`.

## Como decidir

- Mudança que não melhora itens atendidos nem defeitos, e custa mais, volta atrás.
- Se o `/team` não ganhar do `/implement` em defeitos, use o `/implement`. Ele já termina com revisor independente.
