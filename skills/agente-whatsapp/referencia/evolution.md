# Evolution API v2 — as chamadas que a skill usa

Conferidas em 30/11/2026 contra a versão 2.3.7, na VPS da HostGator.

Todas saem de dentro da VPS, para `http://127.0.0.1:8080`, com o cabeçalho `apikey`. Leia a chave sem imprimir:

```bash
k=$(awk -F= '$1=="AUTHENTICATION_API_KEY"{print $2}' /opt/evolution/.env)
```

Se uma chamada devolver erro de formato, consulte a documentação da versão instalada (`curl -s http://127.0.0.1:8080/` mostra a versão) antes de tentar variações: os nomes dos campos mudaram entre versões.

## Criar a instância

```bash
curl -s -X POST http://127.0.0.1:8080/instance/create \
  -H "apikey: $k" -H "content-type: application/json" \
  -d '{"instanceName":"SLUG","integration":"WHATSAPP-BAILEYS","qrcode":true,"groupsIgnore":true}'
```

## Apontar o webhook para o agente

```bash
curl -s -X POST http://127.0.0.1:8080/webhook/set/SLUG \
  -H "apikey: $k" -H "content-type: application/json" \
  -d '{"webhook":{"enabled":true,"url":"http://agente-SLUG:3000/webhook","byEvents":false,"base64":false,"events":["MESSAGES_UPSERT"]}}'
```

Conferir: `curl -s http://127.0.0.1:8080/webhook/find/SLUG -H "apikey: $k"`.

## Estado da conexão

```bash
curl -s http://127.0.0.1:8080/instance/connectionState/SLUG -H "apikey: $k"
```

`open` = conectado. `connecting` = esperando o QR. `close` = desconectado.

## Gerar o QR de novo

```bash
curl -s http://127.0.0.1:8080/instance/connect/SLUG -H "apikey: $k"
```

O caminho mais simples para a pessoa continua sendo o painel: `http://IP:8080/manager`.

## Desconectar um número e apagar tudo dele

```bash
curl -s -X DELETE http://127.0.0.1:8080/instance/delete/SLUG -H "apikey: $k"
```

Apagar a instância remove do banco as mensagens, os contatos e as conversas dela. No ensaio de 30/11/2026, o `DELETE /instance/logout/SLUG` deu erro 500 e o `delete` funcionou sozinho. Depois, peça à pessoa para conferir no celular, em Aparelhos conectados, se o aparelho saiu da lista; se não saiu, ela remove por lá.

Sobra cache no Redis. Só limpe assim se **não houver outra instância** na VPS:

```bash
docker exec redis sh -c 'redis-cli -n 1 --scan --pattern "evolution:baileys:*" | xargs -r redis-cli -n 1 del'
```

## O que o Evolution guarda

Com a configuração do instalador da casa, ao conectar um número o Evolution sincroniza e grava o histórico dele. No ensaio, um número pessoal conectado por cerca de meia hora deixou 36.836 mensagens e 2.477 contatos no banco da VPS. Por isso o número do negócio, e nunca o pessoal.

## Enviar uma mensagem de teste

```bash
curl -s -X POST http://127.0.0.1:8080/message/sendText/SLUG \
  -H "apikey: $k" -H "content-type: application/json" \
  -d '{"number":"5531999998888","text":"teste"}'
```

## O que chega no agente

```json
{
  "event": "messages.upsert",
  "instance": "SLUG",
  "data": {
    "key": { "remoteJid": "5531999998888@s.whatsapp.net", "fromMe": false, "id": "ABC123" },
    "pushName": "Maria",
    "message": { "conversation": "oi" },
    "messageType": "conversation"
  }
}
```

`fromMe: true` é mensagem saída do número do negócio: ou foi o agente, ou foi o dono pelo celular.
