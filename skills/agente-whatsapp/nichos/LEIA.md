# Modelos de atendente por ramo

Cinco pontos de partida para o `prompt.md`, no mesmo formato de `referencia/prompt-modelo.md`, já com as restrições e os casos de chamar a equipe que costumam valer em cada ramo.

| Arquivo | Ramo |
| --- | --- |
| `clinica-odontologica.md` | Clínica odontológica; serve de base para outros consultórios de saúde |
| `pizzaria-delivery.md` | Pizzaria, lanchonete, restaurante com entrega |
| `salao-de-beleza.md` | Salão, barbearia, estética |
| `academia.md` | Academia, estúdio, personal |
| `oficina-mecanica.md` | Oficina, auto center, funilaria |

Como usar:

1. Faça a entrevista do negócio primeiro. O modelo não substitui as respostas do dono.
2. Copie o modelo do ramo, troque o que está entre chaves e apague o cabeçalho até a linha tracejada.
3. Onde o dono disse diferente do modelo, vale o que o dono disse.
4. Fatos (preço, horário, cardápio) ficam no `conhecimento.md`, nunca no prompt.
5. Teste em modo de teste, com as perguntas difíceis do ramo: a urgência, a reclamação, o preço que não pode ser dito.

São cuidados gerais, não orientação jurídica nem regra de conselho profissional. Em ramo regulado, quem confere o que pode ser dito é o dono.

Lembrete do que o atendente não faz, em qualquer ramo: não ouve áudio nem vê imagem (pede para a pessoa escrever), não cancela nem remarca horário na agenda, não recebe pagamento e não manda mensagem em massa.
