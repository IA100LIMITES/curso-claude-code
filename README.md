# Skills do Curso completo de Claude Code

Receitas prontas para o Claude Code montar e entregar projetos para pequenos negócios. Fazem parte do curso da IA Sem Limites; as aulas mostram cada uma em uso.

## Instalar

Não precisa instalar nenhum programa além do Claude Code.

1. Nesta página do GitHub, clique no botão verde **Code** e depois em **Download ZIP**.
2. Extraia o arquivo numa pasta que você **não vai apagar**, por exemplo em Documentos. Não deixe em Downloads.
3. Abra a pasta extraída até enxergar o `README.md` e a pasta `skills`. O Windows costuma criar uma pasta dentro da outra com o mesmo nome; a certa é a de dentro. Copie o caminho dela na barra de endereço do Explorador de Arquivos.
4. No Claude Code (aba Code do app, ou terminal), digite, uma linha por vez, trocando o caminho pelo que você copiou:

```
/plugin marketplace add C:\Users\SEU-USUARIO\Documents\curso-claude-code-main
```

```
/plugin install curso-claude-code@ia-sem-limites
```

**Não apague nem mude de lugar a pasta extraída.** O Claude Code continua lendo dela; sem ela, as skills param de carregar.

### Atualizar

Baixe o ZIP de novo e extraia no mesmo lugar, substituindo os arquivos. Depois abra `/plugin`, aba Marketplaces, escolha "Update marketplace", e feche e abra o Claude Code.

### Deu erro?

- **"Marketplace file not found"**: o caminho aponta para a pasta de fora. Entre mais um nível, até ver o `README.md`.
- **"git not found"**: você digitou o endereço do GitHub em vez do caminho da pasta. Use o caminho da pasta.
- **As skills sumiram ("failed to load")**: a pasta foi apagada ou movida. Extraia o ZIP de novo no mesmo caminho.

### Já usa o Git?

Então pule o ZIP: `/plugin marketplace add IA100LIMITES/curso-claude-code` e depois a segunda linha acima. A atualização passa a ser só o "Update marketplace".

## O que vem

| Skill | Para que serve |
| --- | --- |
| `agente-whatsapp` | Monta um atendente no WhatsApp de um negócio, numa VPS, com modo de teste, passagem para humano e ferramentas (planilha, agenda). |
| `pagina-negocio-local` | Cria a página de um negócio com formulário e painel de contatos, e coloca no ar com endereço próprio e cadeado. |
| `conferencia-antes-de-entregar` | Confere página, formulário, painel e agente antes da entrega. |
| `entrevista-do-cliente` | Faz a entrevista do negócio e escreve os arquivos de base do projeto (CLAUDE.md, conhecimento e pendências), com cuidados para cinco ramos. |
| `diagnostico-do-negocio` | Olha a presença pública de um negócio e diz qual serviço oferecer primeiro, com o que foi visto e o que falta confirmar. |
| `proposta-comercial` | Escreve a proposta de uma página, com instalação e mensalidade separadas. |
| `relatorio-mensal` | Monta o relatório do mês para o cliente, só com números medidos. |

Você não precisa chamar pelo nome: peça o trabalho ("coloque o agente da clínica no ar no WhatsApp") e o Claude Code reconhece a skill. Para chamar direto: `/curso-claude-code:agente-whatsapp`.

## Extras

A skill de WhatsApp traz modelos de atendente para cinco ramos (clínica, pizzaria e delivery, salão, academia e oficina), na pasta `nichos` dela.

A pasta `extras` traz a pasta-modelo de projeto de cliente e os arquivos de apoio do módulo opcional Indo além: a trava do arquivo de segredos, o revisor de texto, o arquivo de avaliações em lote, os comandos úteis e o modelo de `.gitignore`. Não são skills; você copia para o projeto o que quiser. Comece pelo `extras/LEIA.md`.

## Antes de usar

- Leia o `SKILL.md` de cada skill. É texto comum e diz o que ela faz no seu computador e no servidor.
- O agente de WhatsApp conecta por QR Code, que não é o caminho oficial do WhatsApp. Serve para responder quem chama; não faz envio em massa.
- Nunca conecte o seu número pessoal: o servidor passa a guardar as conversas do número conectado.
- Nomes, telefones e conversas de clientes são dados pessoais. As skills guardam tudo no servidor do próprio projeto e não enviam a terceiros além dos serviços que você configurar (modelo de IA, planilha do cliente).

## Sem garantia

Este material é entregue como está, para estudo e uso por sua conta. Teste com um número de teste antes de ligar para um cliente.
