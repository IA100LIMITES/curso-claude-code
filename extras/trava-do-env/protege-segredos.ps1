# Impede o Claude Code de ler ou alterar o arquivo de segredos (.env).
# Fica em .claude/hooks/ dentro da pasta do projeto do cliente.
$entrada = [Console]::In.ReadToEnd() | ConvertFrom-Json
$alvo = "$($entrada.tool_input.file_path) $($entrada.tool_input.command)"
if ($alvo -match '(^|[\\/\s"''])\.env(\.|\s|"|''|$)') {
  [Console]::Error.WriteLine("Regra do projeto: o arquivo .env guarda segredos e nao pode ser lido nem alterado. Peca ao dono do projeto para mexer nele.")
  exit 2
}
exit 0
