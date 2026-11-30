---
name: relatorio-mensal
description: Monta o relatório do mês para o cliente a partir do que o agente de WhatsApp e o site guardaram (quantas pessoas chamaram, quantas o agente resolveu sozinho, quantas vieram fora do horário), em uma página e em linguagem de dono de negócio. Use quando pedirem relatório do mês, resultado do agente, prestação de contas ao cliente, ou números para justificar a mensalidade.
---

# Relatório mensal

O relatório é o que faz o cliente renovar sem você precisar pedir. Uma página, cinco números, uma recomendação. Ele lê no celular, em um minuto.

Regra da skill: **só número que saiu dos dados.** Nada de "estimamos", "economia de X horas" ou "vendas geradas" se isso não foi medido. O agente não sabe se a pessoa comprou.

## Passo 1 — Os números

O script roda na VPS, dentro de um contêiner que já enxerga os dados, e devolve só contagens. O texto das conversas e os telefones não saem do servidor.

Cliente com site e agente:

```bash
ssh -p PORTA root@IP 'docker exec -i site-SLUG node --input-type=module - --site /dados --agente /agente --mes AAAA-MM' < relatorio.mjs
```

Cliente só com agente:

```bash
ssh -p PORTA root@IP 'docker exec -i agente-SLUG node --input-type=module - --agente /dados --mes AAAA-MM' < relatorio.mjs
```

Sem `--mes`, ele usa o mês passado. Informe o horário do negócio para a conta de "fora do horário" sair certa: `--abre 8 --fecha 18 --sabado 12` (pegue do `conhecimento.md`).

Leia o campo `observacoes` do resultado: ele diz o que as contagens não cobrem.

## Passo 2 — O relatório

Escreva `relatorios/AAAA-MM.md` na pasta do cliente, com esta estrutura e nada além dela:

1. **Uma frase de abertura** com o número principal. "Em novembro, 143 pessoas chamaram a clínica no WhatsApp."
2. **Cinco números**, cada um com uma linha explicando em palavras comuns:
   - pessoas atendidas no mês;
   - contatos novos, e por onde vieram (site ou WhatsApp);
   - quantas conversas o agente resolveu sem ninguém da equipe;
   - quantas pessoas chamaram fora do horário de atendimento;
   - quantas passaram para a equipe.
3. **O que mudou** em relação ao mês anterior, se houver relatório anterior na pasta. Só diferenças que importam.
4. **Quem está esperando agora**, se `esperando_resposta_agora` for maior que zero. É o item mais útil para o dono: diga para ele abrir o painel.
5. **Uma recomendação**, concreta e pequena. Exemplos: uma pergunta que apareceu muito e não está no conhecimento; o dia mais movimentado sem ninguém para assumir as conversas; o formulário sem uso.

Para a recomendação, você pode olhar as conversas no servidor (`dados/conversas/`) em busca das perguntas que terminaram em pedido de humano. **Não copie trecho de conversa nem nome de cliente para o relatório**: descreva o assunto ("12 pessoas perguntaram sobre convênio").

## Como escrever

- "Pessoas", não "leads". "Fora do horário", não "off-hours".
- O número de "resolvidas só pelo agente" é o teto, não a certeza: inclui quem desistiu no meio. Escreva "sem precisar da equipe", não "resolvidas com sucesso".
- "Fora do horário" é o argumento mais forte e é verdadeiro: são pessoas que antes ficariam sem resposta até o dia seguinte. Diga isso, sem transformar em dinheiro.
- Se o mês foi fraco, diga. Relatório que só elogia perde o crédito no terceiro mês.
- Mês com menos de 10 pessoas: não calcule porcentagem.

## Passo 3 — Entregar

Mostre o relatório ao usuário antes de qualquer envio. Quem manda ao cliente é ele, pelo canal dele. Sugira mandar junto uma mensagem de duas linhas com o número principal, porque muita gente não abre anexo.

## Limites

- Não mede venda, faturamento nem comparecimento. Se o cliente quiser isso, é a planilha dele que responde, com alguém marcando quem fechou.
- O agente guarda as últimas 60 mensagens por conversa: em conversa muito longa, contagem de mensagens fica abaixo do real. Contagem de pessoas não muda.
- Apagou a pasta de dados, perdeu o histórico: não há como refazer relatório de mês anterior.
