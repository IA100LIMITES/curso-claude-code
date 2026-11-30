---
name: entrevista-do-cliente
description: Conduz a entrevista de um negócio cliente e escreve os arquivos de base do projeto (CLAUDE.md, conhecimento.md e pendências), que as outras skills do curso leem. Use no começo de qualquer projeto para um cliente, quando pedirem para começar um cliente novo, fazer o briefing, entrevistar o dono, montar a pasta do cliente, ou transformar um áudio, anotação ou conversa em informações do negócio.
---

# Entrevista do cliente

Tudo o que você fizer para este cliente depois (atendente, página, proposta, relatório) sai do que for anotado aqui. Erro nesta etapa vira preço errado na página e resposta errada no WhatsApp.

Quem conversa com você é quem está montando o projeto, não o dono do negócio. Essa pessoa não programa: português simples, uma pergunta por vez.

## Antes de perguntar

1. Confira que a conversa está aberta na **pasta deste cliente**, e não na de outro. Se a pasta tiver arquivos de outro negócio, pare e avise.
2. Leia o que já existe na pasta: anotações, transcrição de áudio, cardápio, tabela de preços, prints. **Não pergunte o que já está escrito.** Liste o que você achou e pergunte só o que falta.
3. Pergunte de que jeito a pessoa quer fazer:
   - **ela tem as respostas** (já conversou com o dono): você pergunta, ela responde;
   - **ela ainda vai conversar com o dono**: entregue as perguntas de `perguntas.md` numa lista para ela levar, e pare. Ela volta com as respostas.

## A entrevista

Use `perguntas.md` desta pasta: onze perguntas, na ordem. Uma por vez.

Depois da pergunta 1, veja em `nichos.md` se o ramo do negócio está lá. Se estiver, faça também as perguntas a mais daquele ramo, no ponto em que couberem, e guarde as regras do ramo para o `CLAUDE.md`.

Regras da conversa:

- Se a pessoa não souber, anote **"não informado"** e siga. Não complete com o que seria normal no ramo.
- Preço, horário, endereço e telefone: repita de volta para confirmar antes de anotar. É onde mais se erra.
- Se duas respostas se contradizem (um preço no cardápio e outro na fala), pergunte qual vale. Não escolha.
- Resposta longa demais: resuma em uma frase e confirme.
- Não pergunte senha, chave nem dado de cartão. Não é assunto desta etapa.

## O que você escreve

Três arquivos na raiz da pasta do cliente. Se algum já existir preenchido, mostre o que mudaria e peça um "pode ser" antes de alterar. Se existir ainda no modelo (com trechos entre chaves, vindo da pasta-modelo do curso), preencha direto e não deixe nenhuma chave sobrando.

### 1. `conhecimento.md`: os fatos do negócio

Só o que foi dito ou está em documento do negócio. É o arquivo que o atendente e a página usam como verdade.

Seções, nesta ordem, omitindo a que ficou sem resposta: o negócio em uma frase · serviços ou produtos, com preço (ou "sob consulta") · preços que **não** se dizem por mensagem · dias e horários · endereço e como chegar · formas de pagamento · perguntas frequentes com a resposta certa · o que o negócio não faz.

Nada de adjetivo de propaganda ("o melhor", "referência"), depoimento, número de clientes ou anos de experiência que o dono não tenha dito.

### 2. `CLAUDE.md`: como trabalhar neste projeto

Parta de `modelo-claude-md.md`. Curto: menos de 80 linhas. Entram o nome e o ramo do negócio, com quem se fala e quem aprova, o jeito de falar da casa, o que nunca fazer, as regras do ramo (de `nichos.md`, quando houver) e onde fica cada arquivo. **Os fatos do negócio não se repetem aqui**: o `CLAUDE.md` aponta para o `conhecimento.md`.

Não entram: senha, chave, IP de servidor, telefone pessoal do dono.

### 3. `pendencias.md`: o que falta

Uma lista do que ficou "não informado" e do que depende do dono (fotos, logo, domínio, chip, confirmar um preço). Para cada item, quem resolve. Se não ficou nada pendente, escreva isso em uma linha.

## Para fechar

1. Mostre à pessoa um resumo do que ficou anotado, em linguagem simples, com os preços e horários em destaque, e peça que ela confira.
2. Diga quantas pendências ficaram e quais travam o começo do trabalho.
3. Sugira a mensagem curta para mandar ao dono confirmando os pontos críticos (preços, horário, o que o atendente não pode dizer). Quem envia é a pessoa.
4. Diga o próximo passo: a skill do que foi vendido (atendente, página ou os dois).

## Limites

- Esta skill não fala com o dono do negócio e não envia mensagem a ninguém.
- Ela não pesquisa o negócio na internet para completar resposta. O que o dono não disse fica como pendência.
- Em ramo regulado (saúde, advocacia, contabilidade, finanças), as regras de `nichos.md` são cuidados gerais. O que pode ou não pode na propaganda quem confere é o dono, com o conselho dele.
- Dados de clientes do negócio (lista de pacientes, planilha de contatos) não entram em nenhum dos três arquivos.
