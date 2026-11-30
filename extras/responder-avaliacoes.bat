@echo off
rem Gera as respostas das avaliacoes de uma vez, sem abrir o app.
rem Coloque este arquivo na pasta do cliente, junto de avaliacoes.csv, e de dois cliques.
rem Precisa da linha de comando do Claude Code instalada e logada (aula "Sem tela").
rem Sem acentos de proposito: o Windows embaralha acento em arquivo .bat.

cd /d "%~dp0"

if not exist avaliacoes.csv (
  echo Nao achei o arquivo avaliacoes.csv nesta pasta.
  echo Exporte as avaliacoes para avaliacoes.csv e rode de novo.
  pause
  exit /b 1
)

where claude >nul 2>nul
if errorlevel 1 (
  echo A linha de comando do Claude Code nao esta instalada neste computador.
  echo Veja a aula "Sem tela" do modulo Indo alem.
  pause
  exit /b 1
)

echo Gerando as respostas. Pode levar alguns minutos...
call claude -p "Leia avaliacoes.csv e escreva em respostas.md uma resposta para cada avaliacao, seguindo a skill de responder avaliacoes deste projeto. Numere as respostas na mesma ordem do arquivo e copie o nome de quem avaliou. Nao altere nenhum outro arquivo e nao publique nada." --permission-mode acceptEdits

if errorlevel 1 (
  echo.
  echo Algo deu errado. Leia a mensagem acima. Se falar de login, abra o PowerShell, digite claude e entre na conta.
  pause
  exit /b 1
)

echo.
echo Pronto. Abra respostas.md e leia pelo menos cinco antes de publicar qualquer uma.
pause
