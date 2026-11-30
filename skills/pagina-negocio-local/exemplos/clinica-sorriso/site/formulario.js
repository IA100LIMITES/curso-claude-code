// Envia o formulário sem sair da página. Sem JavaScript, o formulário funciona
// do jeito comum (o servidor devolve para a página com ?enviado=1).
(function () {
  var form = document.getElementById('formulario');
  var retorno = document.getElementById('retorno');
  if (!form || !retorno) return;

  var ERROS = {
    nome: 'Escreva seu nome.',
    whatsapp: 'Confira o WhatsApp: precisa do DDD e do número, como (31) 90000-0000.',
    limite: 'Recebemos muitos pedidos agora. Chame a gente direto no WhatsApp.',
  };
  var PADRAO = 'Não deu para enviar. Chame a gente direto no WhatsApp.';

  function mostrar(texto, certo) {
    retorno.textContent = texto;
    retorno.className = 'retorno ' + (certo ? 'certo' : 'errado');
  }
  function marcar(campo) {
    ['nome', 'whatsapp'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.setAttribute('aria-invalid', id === campo ? 'true' : 'false');
    });
    var alvo = campo && document.getElementById(campo);
    if (alvo) alvo.focus();
  }

  // Voltou do envio sem JavaScript.
  var consulta = new URLSearchParams(location.search);
  if (consulta.get('enviado')) mostrar('Recebemos! Já vamos te chamar no WhatsApp.', true);
  if (consulta.get('erro')) mostrar(ERROS[consulta.get('erro')] || PADRAO, false);

  form.addEventListener('submit', function (evento) {
    evento.preventDefault();
    var botao = form.querySelector('button[type="submit"]');
    var dados = Object.fromEntries(new FormData(form));
    botao.disabled = true;
    mostrar('Enviando…', true);
    fetch('/contato', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(dados),
    })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.ok) {
          form.reset();
          marcar('');
          mostrar('Recebemos! Já vamos te chamar no WhatsApp.', true);
        } else {
          marcar(r.erro);
          mostrar(ERROS[r.erro] || PADRAO, false);
        }
      })
      .catch(function () { mostrar(PADRAO, false); })
      .finally(function () { botao.disabled = false; });
  });
})();
