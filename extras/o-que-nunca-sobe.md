# O que nunca sobe para o GitHub

Vale para todo projeto de cliente, mesmo em repositório privado.

## Nunca sobe

| O quê | Exemplos | Por quê |
| --- | --- | --- |
| **Segredos** | o arquivo `.env`, chave do Evolution, chave do modelo de IA, senha do painel, senha da VPS, chave de acesso ao servidor | Quem tem a chave entra. E o que subiu uma vez fica no histórico, mesmo depois de apagado. |
| **Dados de pessoas** | a pasta `dados`, contatos do formulário, conversas do WhatsApp, planilha de leads exportada, avaliações com nome | São dados pessoais dos clientes do seu cliente. A responsabilidade por eles é dele e sua. |
| **Cópias e exportações** | arquivos `.zip`, backups da pasta, planilhas baixadas | Costumam levar os dois de cima escondidos dentro. |

## Sobe

A página (HTML, estilo, imagens que o cliente autorizou), o arquivo de conhecimento do negócio, o `CLAUDE.md`, as skills do projeto, o `exemplo.env` (o modelo com os nomes das variáveis e **sem** os valores) e o próprio `.gitignore`.

## Antes do primeiro envio

- [ ] O repositório está marcado como **privado**. Confira na criação e de novo depois de criado.
- [ ] O arquivo `.gitignore` está na pasta do projeto (use o modelo do curso).
- [ ] Você pediu ao Claude Code a **lista do que vai subir** e leu a lista inteira.
- [ ] Nenhum arquivo da lista tem senha, chave, telefone ou nome de cliente final.
- [ ] O `exemplo.env` tem só os nomes, sem valor de verdade.

Pedido pronto para copiar:

> Antes de enviar qualquer coisa para o GitHub, me mostre a lista de arquivos que vão subir. Procure nesses arquivos por senha, chave, token, telefone e e-mail de pessoa, e me diga o que achou. Não envie até eu responder.

## Se um segredo subiu

Apagar o arquivo não resolve: ele continua no histórico.

1. **Troque o segredo na origem, agora.** Gere outra chave no serviço, mude a senha do painel, e atualize o `.env` no servidor.
2. Só depois disso, peça ao Claude Code para tirar o arquivo do repositório e incluí-lo no `.gitignore`.
3. Se eram dados de pessoas, avise o dono do negócio. A decisão sobre o que fazer é dele.

## Três lembretes

- Repositório privado protege de curiosos, não de erro: basta um clique para ficar público, e todo mundo que você convidar enxerga tudo.
- Print de tela também vaza. Não mande para o grupo de suporte uma tela com o `.env` aberto.
- A trava da aula de hooks impede o Claude Code de mexer no `.env`. O `.gitignore` impede o `.env` de subir. Use as duas.
