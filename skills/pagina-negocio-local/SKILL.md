---
name: pagina-negocio-local
description: Cria a página de um negócio local (clínica, salão, restaurante, oficina) feita para trazer contato, com formulário, painel de contatos com senha e ligação com o agente de WhatsApp, e coloca no ar na VPS com endereço próprio e cadeado. Use quando pedirem um site, uma página, uma landing page, um formulário de contato, um painel de leads, ou "colocar no ar" para um negócio.
---

# Página de negócio local

Você vai entregar três coisas que funcionam juntas, numa pasta só:

1. **A página**: uma página única, pensada para o celular, que leva a pessoa para o WhatsApp.
2. **O formulário**: quem não quer conversar agora deixa nome e WhatsApp.
3. **O painel**: o dono vê, com senha, quem entrou em contato, por onde, e quem está esperando.

Quem usa esta skill não é programador. Fale em linguagem comum, mostre o que fez e pare nos pontos marcados com **PARE**.

## Avise antes de começar

- **Dado de gente é responsabilidade.** O formulário guarda nome e telefone de clientes. A página precisa dizer para que o contato será usado, o painel tem senha, e nada disso vai para outro lugar além da planilha do próprio cliente.
- **O domínio é do cliente.** Comprado no nome e no cartão dele. Você só aponta.
- **A primeira mensagem não é disparo.** O agente só escreve primeiro para quem acabou de pedir contato no formulário. Nunca use isso com lista.

## O que perguntar

Se já existe `conhecimento.md` do agente de WhatsApp deste cliente, leia e não pergunte de novo. Falta só:

- o WhatsApp do negócio (o mesmo do agente);
- o endereço que o site vai ter (domínio), ou se ainda não tem;
- fotos e logo, se houver (pasta `imagens/`);
- uma cor da marca, se houver.

Sem `conhecimento.md`: pergunte o nome, o que faz, os três serviços principais com preço (ou "sob consulta"), endereço, horário, formas de pagamento e as quatro dúvidas mais comuns. O que o dono não souber fica fora da página. **Não invente preço, depoimento, número de clientes nem foto.**

## Passo 1 — A página

Parta de `exemplos/clinica-sorriso/site/` (três arquivos: `index.html`, `estilo.css`, `formulario.js`). Copie para `site/` na pasta do projeto e reescreva o conteúdo para o negócio.

Regras da página:

- **Uma tela, uma ação.** O botão principal abre o WhatsApp com a mensagem pronta: `https://wa.me/55DDDNUMERO?text=...` com o texto codificado. A mensagem diz de onde a pessoa veio ("vim pelo site e quero ...").
- **O botão do WhatsApp fica sempre visível** no celular (a barra fixa do exemplo).
- **Título fala do resultado para o cliente**, não do negócio. Subtítulo diz a cidade e o bairro: é o que faz a página aparecer em busca local.
- **Preço na página só o que está no conhecimento.** Mudou lá, muda aqui.
- **Fotos reais do negócio ou nenhuma.** Não use foto de banco de imagens fingindo ser o lugar. Se não houver foto, a página do exemplo funciona sem.
- **Cores:** troque as variáveis no topo de `estilo.css`. Confira o contraste do texto sobre a cor da marca.
- **Não mexa** no campo-armadilha do formulário (`name="site"`), nos nomes dos campos (`nome`, `whatsapp`, `interesse`) nem no endereço `/contato`.
- **Nada de senha, chave ou endereço de planilha** dentro de `site/`. Tudo que está nessa pasta é público.
- Scripts só em arquivo dentro de `site/` (o servidor bloqueia script escrito direto no HTML e script de outro site). Se o cliente pedir mapa incorporado ou medição de visitas, avise que isso exige ajustar a proteção no `site.mjs`.
- Atualize o bloco `application/ld+json` (nome, endereço, horário) e o `<title>`.
- Ramos regulados (saúde, advocacia, contabilidade) têm regra de publicidade. Deixe o lugar do responsável técnico no rodapé e avise o usuário para conferir com o cliente o que o conselho dele permite.

Abra a página no computador para o usuário ver (`node servidor/site.mjs` com `PASTA_SITE=./site PASTA_DADOS=./dados PORTA=3000`, depois `http://localhost:3000`) e peça para olhar no tamanho de celular. **PARE** e ajuste o que ele pedir.

## Passo 2 — Formulário e painel

Os dois já vêm prontos em `servidor/site.mjs`. Não reescreva: configure.

- O formulário grava em `dados/contatos.json`, recusa telefone inválido, ignora robô e tem limite por visitante.
- **Planilha:** se o cliente já usa a planilha do agente (skill agente-whatsapp, seção Ferramentas), o formulário anota nela com a situação "veio do site". A senha fica no `.env` do servidor. Ela nunca vai na página.
- **Painel:** `/painel`, com senha. Mostra quatro números (contatos, do site, do WhatsApp, esperando resposta) e a lista. Ele lê as conversas do agente só para contar; não altera nada.
- **Primeira mensagem:** quem preenche o formulário recebe uma mensagem do agente. Para ligar, o agente precisa de `INICIAR_SEGREDO` no `.env` dele e o site do mesmo valor em `AGENTE_SEGREDO`. Em modo de teste, o agente só escreve para os números da lista de teste.

## Passo 3 — Colocar no ar

Pré-requisito: acesso à VPS por chave, como no Passo 1 da skill agente-whatsapp. **Nunca peça a senha da VPS.**

### 3.1 Descubra, não presuma

```bash
ssh -p PORTA root@IP 'docker ps --format "{{.Names}} {{.Ports}}" | grep -i traefik; docker network ls --format "{{.Name}}"; docker inspect traefik --format "{{json .Config.Cmd}}"'
```

Você precisa de três coisas: a **rede** do roteador (na imagem de n8n da HostGator é `n8n-traefik_app_network`), o nome do **emissor do cadeado** (aparece em `certificatesresolvers.NOME.acme`; lá é `le`) e a confirmação de que as portas 80 e 443 são do roteador. Se não houver Traefik na VPS, pare e explique: esta skill não instala roteador.

### 3.2 O endereço

Diga ao usuário qual registro criar no painel do domínio: **tipo A, nome `@` (ou o subdomínio), valor = IP da VPS**. É o único passo que ele faz sozinho. **PARE** até ele confirmar.

Confira antes de subir, porque o cadeado só sai se o endereço já aponta para a VPS:

```bash
nslookup DOMINIO
```

Se ainda não aponta, avise que pode levar de minutos a algumas horas e não suba. Subir antes faz o emissor do cadeado recusar tentativas seguidas e atrasa tudo.

Se o domínio foi registrado na própria HostGator e o `nslookup` não muda depois de uma hora, não insista: a zona de DNS dela pode precisar de um passo manual no painel. Peça ao usuário para conferir no painel do domínio ou com o suporte. *(Ponto ainda não ensaiado com domínio da HostGator.)*

`www` é outro endereço: só inclua se o registro do `www` também existir.

### 3.3 Subir

Na VPS, em `/opt/sites/<slug>/`:

```
site.mjs              (de servidor/)
docker-compose.yml    (de servidor/)
.env                  (a partir de servidor/exemplo.env, chmod 600)
site/                 (a página)
dados/                (vazio)
```

Gere as senhas na VPS (`openssl rand -base64 18` para o painel, `openssl rand -hex 24` para o segredo do agente) e escreva direto no `.env`. Não mostre o `.env` na conversa. A senha do painel você informa ao usuário uma vez, para ele repassar ao cliente.

Se houver agente: acrescente `INICIAR_SEGREDO=<o mesmo segredo>` no `.env` do agente e recrie o agente (`docker compose up -d` na pasta dele).

```bash
cd /opt/sites/<slug> && docker compose up -d && sleep 5 && docker logs site-<slug> --tail 6
```

### 3.4 Conferir

```bash
curl -sI https://DOMINIO | head -1          # 200
curl -sI http://DOMINIO | head -3           # 301/308 para https
curl -s https://DOMINIO/saude                # painel, planilha e agente: true onde foi ligado
curl -s -o /dev/null -w "%{http_code}" https://DOMINIO/painel   # 401
curl -s -o /dev/null -w "%{http_code}" https://DOMINIO/.env     # 404
```

O roteador só começa a entregar o site depois que o contêiner aparece como saudável: nos primeiros 15 a 40 segundos a resposta é **404**, e isso não é erro. O cadeado sai em seguida. Se der erro de certificado depois disso: `docker logs traefik --tail 30` e procure `acme`.

Confira também que os outros serviços da VPS continuam de pé (`docker ps`): o site entra ao lado, não mexe no que já existe.

### 3.5 Teste de verdade

Peça ao usuário para, **do celular dele**:

1. abrir o endereço e ver se nada está cortado;
2. tocar no botão do WhatsApp e ver a mensagem pronta;
3. preencher o formulário com o número de teste e esperar a mensagem do agente;
4. abrir `/painel`, entrar com a senha e achar o próprio contato.

Só então escreva o `ENTREGA.md` do site: endereço, endereço do painel, onde está a senha (não a senha), o que o formulário faz e como tirar do ar.

## Ensaio de 30/11/2026 (VPS da HostGator com a aplicação n8n)

Publicado ao lado do n8n e do Evolution, sem tocar em nenhum dos dois: cadeado emitido em menos de um minuto, endereço sem cadeado redirecionando, formulário gravando, primeira mensagem saindo só para o número da lista de teste, painel recusando sem senha e mostrando os contatos com ela. O servidor enxerga o endereço real do visitante, então o limite por visitante funciona atrás do roteador.

Não ensaiado: domínio registrado de verdade (o ensaio usou um endereço de teste que já aponta para o IP), planilha a partir do formulário ao vivo, e a primeira mensagem chegando num celular.

## Manutenção

| Pedido | O que fazer |
| --- | --- |
| Mudar texto, preço ou foto | Editar `site/` na VPS. Não precisa reiniciar. |
| Trocar a senha do painel | Editar `PAINEL_SENHA` no `.env` e `docker compose up -d`. |
| Trocar a primeira mensagem | Editar `PRIMEIRA_MENSAGEM` no `.env` e `docker compose up -d`. |
| Ver os contatos fora do painel | `dados/contatos.json` |
| Apagar os dados de uma pessoa | Tirar a linha de `dados/contatos.json`, da planilha e a conversa em `dados/conversas/` do agente. |
| Tirar do ar | `docker compose down` na pasta. O cadeado e os dados ficam. |
| Trocar de endereço | Mudar `DOMINIO` no `.env`, apontar o novo registro A, `docker compose up -d`. |

## Limites

- Uma página. Site com várias seções em páginas separadas funciona (arquivos `.html` em `site/`), mas blog, loja e área de cliente são outro projeto.
- O painel é para um dono olhar. Não tem usuários, permissões nem exportação.
- Os limites do formulário ficam na memória: reiniciar o servidor zera a contagem.
- A sessão do painel também: reiniciou, o dono entra de novo.
- Roteador da VPS diferente do Traefik: esta skill não cobre.
