# Pasta-modelo de projeto de cliente

Um ponto de partida para cada cliente novo. Uma pasta por cliente, sempre.

## Como usar

1. Copie esta pasta inteira para onde você guarda os seus projetos e troque o nome para o do negócio, em minúsculas e com hífen: `clinica-sorriso`.
2. Abra o Claude Code **nessa pasta**.
3. Peça: "vamos começar este cliente, faça a entrevista". A skill de entrevista preenche o `CLAUDE.md`, o `conhecimento.md` e o `pendencias.md` com as respostas.
4. Apague este `LEIA.md` da cópia.

## O que tem aqui

| Arquivo | O que é | Quem preenche |
| --- | --- | --- |
| `CLAUDE.md` | Como trabalhar neste projeto: quem aprova, como o negócio fala, o que nunca fazer. O Claude Code lê sozinho a cada conversa. | A entrevista |
| `conhecimento.md` | Os fatos do negócio: serviços, preços, horário, endereço. A página e o atendente tiram tudo daqui. | A entrevista |
| `pendencias.md` | O que falta o dono responder ou entregar. | A entrevista, e você ao longo do projeto |
| `anotacoes.md` | O que o dono disse em conversa, com data. Cole aqui o áudio transcrito ou as suas notas. | Você |

## O que aparece depois

As skills criam o resto conforme o que você vendeu:

- `site/`: a página. Tudo o que fica aqui é público.
- `agente-nome-do-negocio/config/`: as instruções e o conhecimento do atendente.
- `relatorios/`: o relatório de cada mês.
- `diagnostico.md` e a proposta, se você usou essas skills.

## Três cuidados

- **Uma pasta, um cliente.** Não misture dois negócios na mesma pasta: o Claude Code lê tudo o que está nela.
- **Segredo não mora aqui.** Senhas e chaves ficam no arquivo `.env` do servidor. Nesta pasta, no máximo o `exemplo.env`, sem os valores.
- **Lista de clientes do negócio não mora aqui.** Contatos e conversas ficam no servidor do projeto.

Se for guardar a pasta no GitHub, copie antes o `gitignore-modelo.txt` da pasta de extras.
