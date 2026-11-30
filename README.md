# Skills do Curso completo de Claude Code

Receitas prontas para o Claude Code montar e entregar projetos para pequenos negócios. Fazem parte do curso da IA Sem Limites; as aulas mostram cada uma em uso.

## Instalar

No Claude Code (aba Code do app, ou terminal), digite, uma linha por vez:

```
/plugin marketplace add IA100LIMITES/curso-claude-code
```

```
/plugin install curso-claude-code@ia-sem-limites
```

Para atualizar depois: abra `/plugin`, aba Marketplaces, e escolha "Update marketplace".

### Deu erro "git not found"?

O caminho acima precisa do programa Git no computador, e o Windows não vem com ele. Você tem duas saídas:

**Sem instalar nada:**

1. Nesta página do GitHub, clique em **Code → Download ZIP**.
2. Extraia o arquivo numa pasta que você não vai apagar, por exemplo `Documentos\curso-claude-code-main`.
3. No Claude Code, troque o primeiro comando pelo caminho da pasta:

```
/plugin marketplace add C:\Users\SEU-USUARIO\Documents\curso-claude-code-main
```

Depois rode o segundo comando normalmente. Para atualizar por este caminho, baixe o ZIP de novo por cima.

**Instalando o Git** (git-scm.com, instalador padrão, tudo "Next"): feche e abra o app, e os dois comandos do começo passam a funcionar, com atualização por um clique.

## O que vem

| Skill | Para que serve |
| --- | --- |
| `agente-whatsapp` | Monta um atendente no WhatsApp de um negócio, numa VPS, com modo de teste, passagem para humano e ferramentas (planilha, agenda). |
| `pagina-negocio-local` | Cria a página de um negócio com formulário e painel de contatos, e coloca no ar com endereço próprio e cadeado. |
| `conferencia-antes-de-entregar` | Confere página, formulário, painel e agente antes da entrega. |
| `proposta-comercial` | Escreve a proposta de uma página, com instalação e mensalidade separadas. |
| `relatorio-mensal` | Monta o relatório do mês para o cliente, só com números medidos. |

Você não precisa chamar pelo nome: peça o trabalho ("coloque o agente da clínica no ar no WhatsApp") e o Claude Code reconhece a skill. Para chamar direto: `/curso-claude-code:agente-whatsapp`.

## Antes de usar

- Leia o `SKILL.md` de cada skill. É texto comum e diz o que ela faz no seu computador e no servidor.
- O agente de WhatsApp conecta por QR Code, que não é o caminho oficial do WhatsApp. Serve para responder quem chama; não faz envio em massa.
- Nunca conecte o seu número pessoal: o servidor passa a guardar as conversas do número conectado.
- Nomes, telefones e conversas de clientes são dados pessoais. As skills guardam tudo no servidor do próprio projeto e não enviam a terceiros além dos serviços que você configurar (modelo de IA, planilha do cliente).

## Sem garantia

Este material é entregue como está, para estudo e uso por sua conta. Teste com um número de teste antes de ligar para um cliente.
