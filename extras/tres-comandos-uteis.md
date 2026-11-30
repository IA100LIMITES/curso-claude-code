# Três comandos úteis, sem abrir o app

Para quem instalou a linha de comando do Claude Code (aula "Sem tela"). Todos são digitados no PowerShell, **dentro da pasta do cliente**.

Para entrar na pasta: abra a pasta no Explorador de Arquivos, clique na barra de endereço, digite `powershell` e aperte Enter.

Antes de tudo, confira que está instalado:

```
claude --version
```

## 1. Um trabalho em lote que escreve um arquivo

```
claude -p "Leia avaliacoes.csv e escreva em respostas.md uma resposta para cada avaliação, seguindo a skill de responder avaliações deste projeto. Não altere nenhum outro arquivo." --permission-mode acceptEdits
```

`--permission-mode acceptEdits` deixa ele criar e editar arquivo sem perguntar. É a mesma rédea "Accept edits" do app. O pedido diz qual arquivo ele pode escrever; os outros ficam como estão.

## 2. Uma pergunta que só lê, com a resposta guardada num arquivo

```
claude -p "Leia a página em site/index.html e o arquivo conhecimento.md. Liste todo preço ou horário da página que não bate com o conhecimento." --allowedTools "Read,Glob,Grep" > conferencia-de-precos.txt
```

`--allowedTools "Read,Glob,Grep"` deixa só as ferramentas de leitura: ele não consegue alterar nada. O `>` no fim guarda a resposta no arquivo em vez de mostrar na tela.

## 3. O mesmo pedido em várias pastas de cliente

Rode na pasta que contém as pastas dos clientes. Troque os nomes pelos seus.

```
foreach ($cliente in "clinica-sorriso","pizzaria-da-praca","studio-bela") { Push-Location $cliente; claude -p "Leia site/index.html e diga em três linhas se há texto de modelo esquecido, como colchetes ou telefone com zeros." --allowedTools "Read,Glob,Grep" > conferencia.txt; Pop-Location }
```

Cada pasta ganha um `conferencia.txt`. Como é só leitura, nenhum projeto é alterado.

## Três regras

1. **Diga no pedido o que ele pode alterar.** Sem a tela, ninguém aprova nada no meio.
2. **Não rode sem olhar com tudo liberado.** Para lote, liberar edição de arquivo basta. Para conferir, só leitura.
3. **Confira por amostra antes de usar o resultado.** De quarenta respostas, leia pelo menos cinco.

Tudo isso gasta o mesmo limite de uso da sua assinatura. Um lote grande pode consumir o limite da tarde.

## Deu erro?

- **"claude não é reconhecido"**: a linha de comando não está instalada, ou o PowerShell foi aberto antes da instalação. Feche e abra o PowerShell.
- **Mensagem sobre login ou sessão vencida**: o login da linha de comando é separado do login do app. Digite `claude`, sozinho, e entre na conta.
- **Ele diz que não achou a skill ou o arquivo**: você não está dentro da pasta do cliente.
