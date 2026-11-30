---
name: conferencia-antes-de-entregar
description: Confere um projeto de cliente antes da entrega (página, formulário, painel e agente de WhatsApp) e devolve o que passou, o que falhou e o que só dá para testar com um celular. Use quando pedirem para conferir, revisar, testar antes de entregar, fazer o checklist final, ou antes de desligar o modo de teste do agente.
---

# Conferência antes de entregar

O erro que o cliente acha custa mais caro que o erro que você acha. Esta skill roda a parte que uma máquina consegue conferir, e depois conduz a pessoa pela parte que só um celular faz.

Regra da skill: **você relata, não conserta por conta própria.** Mostre o que falhou e pergunte se é para corrigir. E nunca diga "está tudo certo" sem a parte do celular ter sido feita.

## Passo 1 — A parte automática

Você precisa do endereço publicado. Se houver, passe também a pasta da página, o `conhecimento.md` do agente e o WhatsApp do negócio:

```bash
node conferir.mjs --url https://DOMINIO --site ./site --conhecimento ./conhecimento.md --whatsapp 55DDDNUMERO
```

O que ele confere:

- a página abre, com cadeado, e o endereço sem cadeado leva para o com cadeado;
- a página está preparada para celular, tem título e descrição;
- não sobrou texto de modelo (coisa entre colchetes, "lorem ipsum");
- os botões de WhatsApp apontam todos para o mesmo número, o do negócio, e abrem com a mensagem pronta;
- o formulário recusa telefone inválido (o teste não grava contato nenhum);
- o painel não mostra nada sem senha;
- arquivos internos (`.env`, dados) não estão abertos;
- não há senha nem chave nos arquivos da página;
- **todo preço que aparece na página existe no conhecimento do agente.**

Leia o resultado para o usuário em linguagem comum. "aviso" não impede a entrega, mas explique cada um: às vezes é escolha (site sem planilha), às vezes é esquecimento.

O último item é o que mais pega: a página diz um preço e o agente diz outro. Se falhar, pergunte qual dos dois está certo antes de mexer.

## Passo 2 — O agente

Se o cliente tem agente de WhatsApp, repita os seis testes do Passo 6 da skill `agente-whatsapp`, com o agente ainda em modo de teste. Lembre: quem testa manda a primeira mensagem, e `#voltar` entre o teste da pergunta desconhecida e o do pedido de humano.

Confira também no servidor:

```bash
ssh -p PORTA root@IP 'docker ps --format "{{.Names}} {{.Status}}" | grep -E "agente-|site-"; docker logs agente-SLUG --tail 20 | grep -i -E "ATENCAO|falhou|erro"'
```

Tudo "healthy" e nenhuma linha de erro recente.

## Passo 3 — A parte do celular

Peça ao usuário para fazer, um por vez, **no celular dele, fora do Wi-Fi do computador**, e responder sim ou não:

1. A página abriu em poucos segundos? Algo cortado, sobreposto ou pequeno demais para ler?
2. O botão do WhatsApp abriu a conversa do negócio, com a mensagem pronta?
3. Preencheu o formulário com o número de teste: apareceu "Recebemos"? Chegou a mensagem do agente?
4. O contato apareceu no painel, depois de entrar com a senha? E na planilha, se houver?
5. Leu a página inteira em voz alta: algum preço, horário, endereço ou nome errado?

O item 5 parece bobo e é o que mais acha erro.

## Passo 4 — O cliente confere

Antes de ligar para todo mundo, **o cliente** faz os itens 1 a 3 do celular dele e lê a página. É ele quem diz "pode ligar". Só então:

- tire o modo de teste do agente (esvaziar `SO_ESTES_NUMEROS` e `docker compose up -d`);
- rode o Passo 1 mais uma vez;
- escreva ou atualize o `ENTREGA.md`.

## O relatório

Devolva ao usuário, nesta ordem:

1. **Pode entregar?** Sim, ou não e por quê, em uma frase.
2. **O que falhou**, com o que fazer em cada um.
3. **O que não foi testado** e por quê. Não esconda: "não testei o formulário no celular porque você não tinha o número de teste à mão" é uma resposta honesta.
4. **Avisos** que o cliente deveria saber.

## Limites

- Não mede velocidade de verdade nem acessibilidade completa; confere o básico.
- A comparação de preços olha valores em reais. "Sob consulta" na página e preço no agente (ou o contrário) passa sem alarme: é por isso que alguém lê a página em voz alta.
- Não confere texto: erro de português e promessa exagerada continuam sendo trabalho de gente.
- Ramo regulado (saúde, advocacia, contabilidade): a skill não sabe o que o conselho do cliente permite anunciar.
