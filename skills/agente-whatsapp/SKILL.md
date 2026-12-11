---
name: agente-whatsapp
description: Monta um agente de IA que atende clientes no WhatsApp, numa VPS do próprio aluno, com Evolution API. Use quando a pessoa pedir para criar, instalar, colocar no ar, ajustar, pausar ou consertar um agente/atendente/robô de WhatsApp para um negócio (dela ou de um cliente), ou falar em "agente no WhatsApp", "atendente de IA", "chatbot do zap".
---

# Agente de WhatsApp

Você vai colocar no ar um atendente de IA no WhatsApp de um negócio. A pessoa do outro lado **não programa**: fale em português simples, faça uma pergunta por vez, e nunca peça para ela editar arquivo ou rodar comando além dos dois indicados abaixo.

O agente é um programa pequeno (`servidor/agente.mjs`) que roda em Docker na VPS, ao lado do Evolution API. O Evolution fala com o WhatsApp; o agente recebe cada mensagem, consulta o modelo de IA e responde. Cada cliente tem o seu agente, com o seu número, na mesma VPS.

## Antes de começar: três avisos que você dá à pessoa

1. **Número.** Use um número só do negócio, de preferência um chip novo com WhatsApp Business. Nunca o número pessoal, por dois motivos: fora do modo de teste o agente responde a quem escrever, e o Evolution guarda na VPS as conversas, os contatos e o histórico de **todo** número conectado, mesmo das conversas que o agente ignora. Se a pessoa disser que vai ler o QR com o número pessoal, avise isso antes e peça confirmação.
2. **Risco.** Conexão por QR Code não é a oficial da Meta. Um número pode ser bloqueado, principalmente se for novo e mandar muita mensagem. Para atender quem chama, o risco é baixo; para disparo em massa, esta skill não serve.
3. **Custos.** A VPS é mensal. O modelo de IA tem cota gratuita no Google AI Studio, que acaba em dias de muito movimento; acima disso, paga-se por uso.

## O que você precisa da pessoa

Pergunte só o que faltar, uma coisa por vez:

- IP da VPS e a porta do SSH (na VPS da HostGator com n8n a porta é **22022**).
- Nome do negócio (vira o `SLUG`: minúsculas, números e hífen, ex.: `clinica-sorriso`).
- A chave do modelo de IA. Padrão: Google AI Studio (`aistudio.google.com/apikey`), `PROVEDOR=gemini`. Alternativa: OpenRouter, com `MODELO` preenchido.
- O WhatsApp do dono, que recebe os avisos (`AVISAR_NUMERO`).
- Um ou dois números para o teste (`SO_ESTES_NUMEROS`).

**Segredos:** nunca peça a senha da VPS. Chaves de IA a pessoa cola na conversa uma vez; você grava só no `.env` da VPS, não em arquivo local nem em resumo.

## Passo 1 — Acesso à VPS sem senha

Você não consegue digitar senha. Então:

1. Crie uma chave local, se não existir: `ssh-keygen -t ed25519 -N "" -f ~/.ssh/agente_vps` (não sobrescreva uma que já existe).
2. Peça à pessoa para rodar **ela mesma**, no terminal dela, um único comando que copia a chave. Ele pede a senha de root uma vez:

   Windows (PowerShell):
   ```
   type $env:USERPROFILE\.ssh\agente_vps.pub | ssh -p 22022 root@IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
   ```
   Mac:
   ```
   cat ~/.ssh/agente_vps.pub | ssh -p 22022 root@IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
   ```
3. Confira: `ssh -i ~/.ssh/agente_vps -p 22022 -o BatchMode=yes -o StrictHostKeyChecking=accept-new root@IP "echo ok"`.

Daqui em diante todo comando remoto usa esse `ssh -i ... -p ...`. Chame de `VPS` mentalmente.

## Passo 2 — Evolution no ar

```
VPS "docker ps --format '{{.Names}} {{.Image}}' | grep -i 'evolution-api:' ; grep -c AUTHENTICATION_API_KEY /opt/evolution/.env"
```

A primeira coluna é o **nome do container** do Evolution (na VPS da HostGator é `evolution_api`). Guarde: ele entra no endereço `EVOLUTION_URL=http://<container>:8080`. Não presuma o nome.

- **Está lá:** siga.
- **Não está:** instale com o instalador da casa (não mexe no n8n e pode rodar de novo):
  ```
  VPS "curl -fsSL https://raw.githubusercontent.com/IA100LIMITES/vps-hostgator-evolution/HEAD/instalar.sh | bash"
  ```
  Leva alguns minutos. Se falhar, mostre a última tela à pessoa e pare.

Depois pegue o que o agente precisa, sem imprimir a chave na conversa:

```
VPS "docker inspect -f '{{range \$k, \$v := .NetworkSettings.Networks}}{{println \$k}}{{end}}' <container>"
```

A rede que aparecer é a `REDE_EVOLUTION` (na VPS da HostGator: `n8n-traefik_app_network`). Se vierem duas, use qualquer uma: o que importa é o agente estar na mesma rede do Evolution.

## Passo 3 — Entrevista do negócio e o prompt

Se a pasta do cliente já tem `conhecimento.md` e `CLAUDE.md` (feitos na entrevista do cliente), leia os dois e pergunte só o que faltar. Senão, faça a entrevista de `referencia/entrevista.md`, uma pergunta por vez. Com as respostas, escreva dois arquivos locais numa pasta `agente-<slug>/config/`:

- `prompt.md`: a partir de `referencia/prompt-modelo.md`. Quem é, tom, o que faz, o que nunca faz, quando chama um humano. Se o ramo for clínica, pizzaria ou delivery, salão, academia ou oficina, parta do modelo do ramo em `nichos/` (leia `nichos/LEIA.md`); onde o dono disse diferente do modelo, vale o que o dono disse.
- `conhecimento.md`: os fatos do negócio (serviços, preços, horário, endereço, formas de pagamento, perguntas frequentes). Só o que a pessoa disse. O que ela não souber, deixe de fora; o agente foi instruído a não inventar.

Mostre os dois à pessoa em linguagem simples e peça um "pode ser" antes de subir.

## Passo 4 — Subir o agente

Na VPS, cada agente mora em `/opt/agentes/<slug>/`.

1. `VPS "mkdir -p /opt/agentes/<slug>/config /opt/agentes/<slug>/dados && chmod 700 /opt/agentes/<slug>"`
2. Copie com `scp -i ~/.ssh/agente_vps -P 22022`: `servidor/agente.mjs` e `servidor/docker-compose.yml` para a pasta, `prompt.md` e `conhecimento.md` para `config/`.
3. Escreva o `.env` **na VPS**, a partir de `servidor/exemplo.env`. A chave do Evolution entra por comando remoto, sem passar pela conversa:
   ```
   VPS "cd /opt/agentes/<slug> && k=\$(awk -F= '\$1==\"AUTHENTICATION_API_KEY\"{print \$2}' /opt/evolution/.env) && sed -i \"s|^EVOLUTION_CHAVE=.*|EVOLUTION_CHAVE=\$k|\" .env && chmod 600 .env"
   ```
   **Sempre comece com `SO_ESTES_NUMEROS` preenchido.**
4. `VPS "cd /opt/agentes/<slug> && docker compose up -d && sleep 5 && docker logs --tail 5 agente-<slug>"`

O log tem de mostrar `ouvindo na porta 3000` e `MODO DE TESTE`. Confira também que os dois se enxergam:

```
VPS "docker exec <container> wget -qO- http://agente-<slug>:3000/saude; docker exec agente-<slug> wget -qO- http://<container>:8080/ | head -c 80"
```

## Passo 5 — Conectar o número

As chamadas ao Evolution saem de dentro da VPS (`curl` para `http://127.0.0.1:8080`, com `-H "apikey: $k"`, lendo `k` do `.env` como acima). Os formatos exatos estão em `referencia/evolution.md`.

1. Crie a instância com o nome do `SLUG`.
2. Aponte o webhook dela para `http://agente-<slug>:3000/webhook`, evento `MESSAGES_UPSERT`.
3. QR Code: peça à pessoa para abrir `http://IP:8080/manager`, entrar com a chave (ela vê com `cat /root/acessos-agente.txt` no console, ou você lê e mostra **só neste momento**), abrir a instância e ler o QR com o celular do negócio em WhatsApp → Aparelhos conectados.
4. Confira o estado: precisa estar `open`.

## Passo 6 — Testar antes de liberar

**Antes de tudo, avise:** quem testa manda a primeira mensagem, e o dono **não escreve nessa conversa antes**. Se o dono escrever pelo celular (por exemplo, combinando o teste com a pessoa), o agente entende que um humano assumiu e fica calado ali por 6 horas. É o erro mais comum do primeiro teste. Se aconteceu, o dono manda `#voltar` na conversa.

Peça as mensagens abaixo, uma por vez, e leia o log (`docker logs --tail 30 agente-<slug>`) a cada uma. Toda mensagem que chega aparece como `recebi de <número>`; se a conversa estiver pausada, o log diz `calado`.

1. Um "oi": responde em cerca de 15 segundos, no tom combinado.
2. Uma pergunta que está no conhecimento: responde certo.
3. Uma pergunta que **não** está: diz que vai confirmar com a equipe, não inventa, o dono recebe o aviso "Precisa de você" e a conversa fica pausada.
4. O dono manda `#voltar` nessa conversa. A pessoa manda outra mensagem: o agente volta a responder.
5. "Quero falar com uma pessoa": avisa que a equipe assume, o dono é avisado, a conversa pausa.
6. Do celular do negócio, o dono responde à mão em qualquer conversa liberada: o agente se cala nela.

Se nada aparece no log quando a mensagem chega, o problema está antes do agente: confira o webhook e o estado da instância. Lembre que o número de teste precisa estar em `SO_ESTES_NUMEROS` (com ou sem o nono dígito, tanto faz).

Só diga que está funcionando o que você viu funcionar. Se um dos testes falhar, conserte antes de seguir.

## Passo 7 — Liberar e entregar

Com o "pode liberar" da pessoa: esvazie `SO_ESTES_NUMEROS` no `.env` e rode `docker compose up -d` na pasta. O log passa a dizer `respondendo a todos os contatos`.

Escreva `agente-<slug>/ENTREGA.md` para a pessoa (e para o cliente dela), sem nenhuma chave:

- o número conectado e o que o agente faz;
- como assumir uma conversa (responder pelo celular) e devolver (`#voltar`), e como calar (`#pausar`);
- como pedir mudança ("fale para o Claude Code: mude o horário de atendimento do agente da clínica");
- o que fazer se o celular desconectar (ler o QR de novo no painel);
- onde ficam os contatos: `dados/leads.csv`.

## Ferramentas: ligar o agente em outros sistemas

O agente pode **fazer** coisas no meio da conversa: anotar numa planilha, consultar horário, reservar, chamar o sistema que o cliente já usa. Cada ferramenta é uma chamada HTTP descrita em `config/ferramentas.json` (uma lista). O arquivo é relido a cada resposta: copiou, está valendo.

```json
{
  "nome": "anotar_lead",
  "descricao": "Quando usar, em uma ou duas frases. É o que o modelo lê para decidir.",
  "parametros": { "type": "object", "properties": { "nome": { "type": "string" } }, "required": ["nome"] },
  "metodo": "POST",
  "url": "https://...",
  "cabecalhos": { "Authorization": "Bearer ${SEGREDO_X}" },
  "consulta": {},
  "corpo": { "nome": "{nome}", "telefone": "{numero}" },
  "avisar_dono": "Opcional: mensagem ao dono quando der certo. {nome}"
}
```

- `{campo}` vira o que o modelo informou. Sempre disponíveis: `{numero}`, `{nome_contato}`, `{hoje}`, `{agora}`.
- `${SEGREDO_X}` vira a variável `SEGREDO_X` do `.env` do agente. **Toda chave e toda URL secreta entram assim**, nunca escritas no JSON. O modelo não vê segredos. Depois de mudar o `.env`, rode `docker compose up -d` na pasta.
- `nome`: minúsculas, números e `_`. `url` precisa começar com `http`.
- Sem `corpo`, um POST envia os campos do modelo mais `numero` e `nome_contato`.
- Se a chamada falha, o agente diz ao cliente que vai confirmar com a equipe e passa a conversa para o dono. Ele não mostra erro técnico.

**Duas travas, para o dado que não se inventa.** Modelo pequeno completa o que falta: no ensaio de 11/12/2026 ele reservou com um e-mail que o cliente não tinha passado e mandou o horário sem o fuso. Pedir no prompt não bastou. Cada parâmetro aceita duas chaves que o programa confere antes de fazer a chamada (o modelo não as vê):

```json
"inicio": { "type": "string", "formato": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?[+-]\\d{2}:\\d{2}$" },
"email":  { "type": "string", "do_cliente": true }
```

- `"formato"`: expressão regular. Se o valor não bate, a chamada não sai.
- `"do_cliente": true`: o valor precisa estar escrito numa mensagem do cliente, nesta conversa. Use em e-mail, CPF, código de pedido.
- Recusada, a ferramenta devolve o motivo ao modelo, que corrige ou pergunta ao cliente. No log aparece `ferramenta <nome> recusada (...)`. O modelo `ferramentas-agenda-calcom.json` já vem com as duas.
- Ao escrever uma ferramenta nova que grava em outro sistema, ponha `do_cliente` em todo campo que identifica a pessoa.

**Modelos prontos** em `modelos/`:

| Arquivo | Para quê | O que a pessoa precisa fazer |
|---|---|---|
| `ferramentas-planilha.json` + `planilha-apps-script.js` | Cada contato vira uma linha na planilha do Google do cliente | Colar o script na planilha, implantar como App da Web e te passar a URL. Guie passo a passo, um clique por vez. |
| `ferramentas-agenda-calcom.json` | Ver horários livres e reservar no Cal.com | Criar a conta, um tipo de evento, e te passar a chave de API e o número do evento. |

Para juntar dois modelos, junte as listas num só `ferramentas.json`.

Notas do ensaio de 30/11/2026:
- **Cal.com:** peça só a chave. O número do evento você mesmo descobre: `curl -s https://api.cal.com/v2/event-types -H "Authorization: Bearer $CHAVE" -H "cal-api-version: 2026-06-12"` lista os eventos com `id`, `title` e `lengthInMinutes`. Mostre os títulos e pergunte qual é.
- **Planilha:** ao implantar, a pessoa escolhe "Executar como: eu" e "Quem pode acessar: qualquer pessoa", e autoriza uma vez. Quem clica em "Autorizar acesso" é ela, não você.
- **Planilha, teste direto:** o endereço `/exec` responde com um redirecionamento. Teste com `curl -sL -d '{...}' -H "content-type: application/json" URL` (sem `-X POST`, que quebra o redirecionamento e devolve uma página HTML).
- Se o log mostrar `ferramenta ignorada`, o segredo da URL não está no `.env` ou o container não foi recriado depois de mudar o `.env`.

**Sistema que não tem modelo pronto** ("liga no meu CRM"): leia a documentação da API do sistema, escreva a ferramenta, e **teste a chamada com `curl` de dentro da VPS antes** de entregar ao agente. Só depois de ver a resposta certa, copie o arquivo. Uma ferramenta por ação, com descrição que diga quando usar.

**Sempre teste no WhatsApp** depois de ligar uma ferramenta: peça à pessoa para provocar o uso (pedir um horário, por exemplo), leia o log (`ferramenta <nome> ok` ou `falhou`) e confira no sistema de destino que o dado chegou. O modelo gratuito às vezes diz que fez sem chamar a ferramenta: se o log não mostra a chamada, não está funcionando, por mais que a resposta pareça boa.

## Manutenção

| Pedido | O que fazer |
|---|---|
| Mudar o que ele fala ou sabe | Edite `config/prompt.md` ou `conhecimento.md` e copie de novo. Não precisa reiniciar. |
| "Parou de responder" | `docker ps`, `docker logs --tail 50 agente-<slug>`, estado da instância. Causas comuns: celular desconectou, cota da IA acabou, conversa pausada. |
| Baixar os contatos | `scp` de `dados/leads.csv`. |
| Desligar | `docker compose down` na pasta. Os dados ficam. |
| Outro cliente na mesma VPS | Repita do passo 3 com outro `SLUG`. Cada agente usa cerca de 60 MB. |

## Primeira mensagem para quem veio do site

O agente só responde; ele não puxa conversa. A única exceção é quem acabou de pedir contato no formulário do site (skill `pagina-negocio-local`): com `INICIAR_SEGREDO` no `.env`, o site pede ao agente uma mensagem para aquela pessoa. Vale o modo de teste, há teto por hora (`INICIAR_POR_HORA`, padrão 20) e quem já está conversando não recebe. Não use esse caminho para lista: é o jeito mais rápido de bloquear o número.

## Limites desta versão

- Só texto. Áudio e imagem recebem um pedido educado para escrever.
- Ferramentas são chamadas HTTP simples. Sistema que exige login com tela de autorização (OAuth) não entra direto: use um intermediário, como o script da planilha.
- Não cancela nem remarca horário no modelo de agenda pronto.
- Não faz disparo.

Se a pessoa pedir algo fora disso, diga que não está pronto e proponha construir, em vez de improvisar em produção.
