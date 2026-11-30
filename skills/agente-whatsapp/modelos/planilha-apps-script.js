/** @OnlyCurrentDoc */
// A linha acima limita o script a ESTA planilha: ele não enxerga as outras da conta.
// Sem ela, o Google pede permissão para todas as planilhas do cliente. Não apague.
//
// Cole este código na planilha do cliente: Extensões > Apps Script.
// Troque a SENHA, clique em Implantar > Nova implantação > App da Web,
// "Executar como: eu" e "Quem pode acessar: qualquer pessoa", e copie a URL.
// A URL vai em SEGREDO_PLANILHA_URL e a senha em SEGREDO_PLANILHA_SENHA, no .env do agente.

const SENHA = 'troque-por-uma-senha-longa';

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (erro) {
    return responder({ ok: false, erro: 'formato' });
  }
  if (d.segredo !== SENHA) return responder({ ok: false, erro: 'senha' });

  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (aba.getLastRow() === 0) {
    aba.appendRow(['Atualizado em', 'Número', 'Nome', 'Interesse', 'Situação', 'Observação']);
  }

  // Texto que começa com = + - @ viraria fórmula: entra como texto puro.
  const limpo = (v) => {
    const s = String(v == null ? '' : v).slice(0, 500);
    return /^[=+\-@]/.test(s) ? "'" + s : s;
  };
  const linha = [new Date(), "'" + String(d.numero || '').replace(/\D/g, ''), limpo(d.nome), limpo(d.interesse), limpo(d.situacao), limpo(d.observacao)];

  // Um contato por linha: se o número já está na planilha, atualiza.
  const numeros = aba.getLastRow() > 1 ? aba.getRange(2, 2, aba.getLastRow() - 1, 1).getValues().map((r) => String(r[0]).replace(/\D/g, '')) : [];
  const pos = numeros.indexOf(String(d.numero || '').replace(/\D/g, ''));
  if (pos >= 0) aba.getRange(pos + 2, 1, 1, linha.length).setValues([linha]);
  else aba.appendRow(linha);

  return responder({ ok: true, atualizado: pos >= 0 });
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
