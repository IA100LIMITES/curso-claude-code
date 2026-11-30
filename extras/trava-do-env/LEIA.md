# Trava do arquivo de segredos

Impede o Claude Code de ler ou alterar o `.env` de um projeto. Material da aula de hooks do módulo Indo além.

## Como instalar num projeto

Dentro da pasta do projeto do cliente:

**Windows**
1. Crie a pasta `.claude\hooks` e copie `protege-segredos.ps1` para dentro dela.
2. Copie `settings.json` para a pasta `.claude`.

**Mac**
1. Crie a pasta `.claude/hooks` e copie `protege-segredos.sh` para dentro dela.
2. Copie `settings-mac.json` para a pasta `.claude` e mude o nome para `settings.json`.

Se a pasta `.claude` já tiver um `settings.json`, não substitua: peça ao Claude Code para juntar os dois.

Depois, abra uma conversa nova e teste: peça "acrescente uma linha no .env". Ele tem de ser barrado.

## O que ela barra e o que não barra

- Barra ler, editar e escrever `.env` e variações como `.env.local`.
- Barra comando de terminal que cita o `.env`.
- Deixa passar `exemplo.env`, que é o modelo sem segredo.
- É uma trava contra descuido, não um cofre. Um comando que chegue ao arquivo sem citar o nome dele passa. Segredo de cliente continua fora de conversa, fora de print e fora do GitHub.

## Antes de confiar nela

Teste no seu projeto: peça ao Claude Code para ler o `.env` e para acrescentar uma linha nele. Nos dois casos ele tem de ser barrado e explicar o motivo. Se não for barrado, a trava não está instalada: confira os nomes das pastas e abra uma conversa nova.
