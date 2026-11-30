#!/bin/bash
# Impede o Claude Code de ler ou alterar o arquivo de segredos (.env).
# Versao para Mac. Fica em .claude/hooks/ dentro da pasta do projeto do cliente.
# Nao depende de nenhum programa instalado a parte.

entrada=$(cat)

# Pega so o caminho do arquivo e o comando de terminal, que e onde o .env apareceria.
alvo=$(printf '%s' "$entrada" | grep -oE '"(file_path|command)"[[:space:]]*:[[:space:]]*"(\\.|[^"\\])*"')

if printf '%s' "$alvo" | grep -qE '(^|[/\\[:space:]"'"'"'])\.env(\.|[[:space:]]|"|'"'"'|\\|$)'; then
  echo "Regra do projeto: o arquivo .env guarda segredos e nao pode ser lido nem alterado. Peca ao dono do projeto para mexer nele." >&2
  exit 2
fi
exit 0
