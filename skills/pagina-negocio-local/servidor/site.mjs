// Site de negocio local — servidor.
//
// Um arquivo so, sem dependencias: roda com "node site.mjs" (Node 20+).
// Faz tres coisas:
//   1. entrega a pagina que esta em /site (index.html, estilo.css, imagens);
//   2. recebe o formulario (POST /contato), guarda o contato, e por tras:
//        - anota na planilha do cliente (se PLANILHA_URL estiver preenchida);
//        - pede ao agente de WhatsApp a primeira mensagem (se AGENTE_URL e
//          AGENTE_SEGREDO estiverem preenchidos);
//   3. mostra o painel (/painel), com senha: contatos do periodo, de onde vieram
//      (site ou WhatsApp) e quais estao sem resposta.
//
// A senha da planilha e a do painel ficam no .env, nunca na pagina.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const env = process.env;

const CFG = {
  porta: Number(env.PORTA || 3000),
  site: path.resolve(env.PASTA_SITE || '/site'),
  dados: env.PASTA_DADOS || '/dados',
  agenteDados: env.PASTA_AGENTE || '/agente',
  negocio: env.NOME_NEGOCIO || 'Painel',
  painelSenha: env.PAINEL_SENHA || '',
  planilhaUrl: env.PLANILHA_URL || '',
  planilhaSenha: env.PLANILHA_SENHA || '',
  agenteUrl: (env.AGENTE_URL || '').replace(/\/+$/, ''),
  agenteSegredo: env.AGENTE_SEGREDO || '',
  primeiraMensagem: env.PRIMEIRA_MENSAGEM || '',
  porIpHora: Number(env.CONTATOS_POR_IP_HORA || 5),
  porDia: Number(env.CONTATOS_POR_DIA || 200),
  fuso: env.TZ || 'America/Sao_Paulo',
};

function log(...a) {
  console.log(new Date().toISOString(), ...a);
}

const digitos = (v) => String(v || '').replace(/\D/g, '');
// Mesmo criterio do agente: celular do Brasil comparado sem o nono digito.
function canonico(v) {
  const n = digitos(v);
  return n.length === 13 && n.startsWith('55') && n[4] === '9' ? n.slice(0, 4) + n.slice(5) : n;
}
// "(31) 91111-0001" -> "5531911110001". Devolve '' se nao parece telefone do Brasil.
function telefoneBR(v) {
  let n = digitos(v).replace(/^0+/, '');
  if (n.length === 12 || n.length === 13) {
    if (!n.startsWith('55')) return '';
    n = n.slice(2);
  }
  if (n.length !== 10 && n.length !== 11) return '';
  const ddd = Number(n.slice(0, 2));
  if (ddd < 11) return '';
  if (n.length === 11 && n[2] !== '9') return '';
  return '55' + n;
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const limpar = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------------------------------------------------------------- limites

// Contador simples por chave, com janela. Memoria so: reiniciar zera, e tudo bem.
const janelas = new Map();
function passou(chave, maximo, janelaMs) {
  const agora = Date.now();
  const lista = (janelas.get(chave) || []).filter((t) => agora - t < janelaMs);
  if (lista.length >= maximo) {
    janelas.set(chave, lista);
    return false;
  }
  lista.push(agora);
  janelas.set(chave, lista);
  if (janelas.size > 5000) for (const [k, l] of janelas) if (!l.some((t) => agora - t < 24 * 3600e3)) janelas.delete(k);
  return true;
}

// Atras do roteador da VPS, o endereco de quem visitou vem em X-Real-Ip.
function ipDe(req) {
  const real = String(req.headers['x-real-ip'] || '').trim();
  if (real) return real;
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return xff[xff.length - 1] || req.socket.remoteAddress || '';
}

// ---------------------------------------------------------------- contatos

const arqContatos = () => path.join(CFG.dados, 'contatos.json');
let fila = Promise.resolve();
function emFila(tarefa) {
  const p = fila.then(tarefa);
  fila = p.catch(() => {});
  return p;
}

async function lerContatos() {
  try {
    const l = JSON.parse(await fs.readFile(arqContatos(), 'utf8'));
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

async function gravarContatos(l) {
  await fs.mkdir(CFG.dados, { recursive: true });
  await fs.writeFile(`${arqContatos()}.tmp`, JSON.stringify(l, null, 2));
  await fs.rename(`${arqContatos()}.tmp`, arqContatos());
}

async function anotarNaPlanilha(c) {
  if (!CFG.planilhaUrl) return;
  try {
    const r = await fetch(CFG.planilhaUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(20000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ segredo: CFG.planilhaSenha, numero: c.numero, nome: c.nome, interesse: c.interesse, situacao: 'veio do site', observacao: '' }),
    });
    const texto = (await r.text()).slice(0, 200);
    log('planilha', r.ok && /"ok":\s*true/.test(texto) ? 'ok' : `falhou (${r.status} ${texto})`);
  } catch (e) {
    log('planilha falhou:', e.message);
  }
}

async function pedirPrimeiraMensagem(c) {
  if (!CFG.agenteUrl || !CFG.agenteSegredo || !CFG.primeiraMensagem) return;
  const primeiroNome = c.nome.split(' ')[0];
  const texto = CFG.primeiraMensagem.replace(/\{nome\}/g, primeiroNome).replace(/\{interesse\}/g, c.interesse || 'atendimento');
  try {
    const r = await fetch(`${CFG.agenteUrl}/iniciar`, {
      method: 'POST',
      signal: AbortSignal.timeout(40000),
      headers: { 'content-type': 'application/json', 'x-segredo': CFG.agenteSegredo },
      body: JSON.stringify({ numero: c.numero, nome: c.nome, interesse: c.interesse, texto }),
    });
    log('primeira mensagem para', c.numero, '-', (await r.text()).slice(0, 200));
  } catch (e) {
    log('primeira mensagem falhou:', e.message);
  }
}

// ---------------------------------------------------------------- painel: dados

// O que o agente de WhatsApp guardou (pasta dele, montada so para leitura).
async function lerConversasDoAgente() {
  const pasta = path.join(CFG.agenteDados, 'conversas');
  let arquivos = [];
  try {
    arquivos = (await fs.readdir(pasta)).filter((a) => a.endsWith('.json'));
  } catch {
    return [];
  }
  const saida = [];
  for (const a of arquivos) {
    try {
      const c = JSON.parse(await fs.readFile(path.join(pasta, a), 'utf8'));
      const msgs = Array.isArray(c.mensagens) ? c.mensagens : [];
      if (!msgs.length) continue;
      const ultima = msgs[msgs.length - 1];
      const primeiraCliente = msgs.find((m) => m.papel === 'cliente');
      saida.push({
        numero: digitos(c.numero),
        nome: c.nome || '',
        primeiraQuando: msgs[0].quando || 0,
        primeiraTexto: primeiraCliente?.texto || '',
        ultimaPapel: ultima.papel,
        ultimaQuando: ultima.quando || 0,
        teveResposta: msgs.some((m) => m.papel === 'agente' || m.papel === 'humano'),
        comEquipe: Number(c.pausadoAte || 0) > Date.now(),
      });
    } catch {
      /* arquivo sendo gravado: aparece na proxima vez */
    }
  }
  return saida;
}

// Junta site e WhatsApp numa linha por pessoa. A origem e por onde ela chegou primeiro.
async function montarPainel(dias) {
  const desde = Date.now() - dias * 24 * 3600e3;
  const contatos = await lerContatos();
  const conversas = await lerConversasDoAgente();
  const porNumero = new Map();

  for (const c of contatos) {
    const k = canonico(c.numero);
    const atual = porNumero.get(k);
    if (atual) {
      atual.atendido = atual.atendido || Boolean(c.atendido);
      continue; // preencheu duas vezes: vale o primeiro
    }
    porNumero.set(k, { numero: c.numero, nome: c.nome, origem: 'site', quando: c.quando, assunto: c.interesse, atendido: Boolean(c.atendido), conversa: null });
  }
  for (const v of conversas) {
    const k = canonico(v.numero);
    const atual = porNumero.get(k);
    if (atual) {
      atual.conversa = v;
      if (v.primeiraQuando && v.primeiraQuando < atual.quando) atual.origem = 'whatsapp';
      continue;
    }
    porNumero.set(k, { numero: v.numero, nome: v.nome, origem: 'whatsapp', quando: v.primeiraQuando, assunto: v.primeiraTexto, atendido: false, conversa: v });
  }

  const linhas = [...porNumero.values()]
    .filter((l) => l.quando >= desde || (l.conversa && l.conversa.ultimaQuando >= desde))
    .map((l) => {
      const v = l.conversa;
      let situacao;
      if (v?.comEquipe && v.ultimaPapel === 'cliente') situacao = 'precisa';
      else if (v && v.ultimaPapel === 'cliente' && Date.now() - v.ultimaQuando > 5 * 60e3) situacao = 'sem_resposta';
      else if (v?.teveResposta || l.atendido) situacao = 'respondido';
      else if (v) situacao = 'respondido'; // acabou de escrever: o agente esta respondendo
      else situacao = 'sem_resposta'; // veio do site e ninguem falou com a pessoa ainda
      return { ...l, situacao };
    })
    .sort((a, b) => b.quando - a.quando);

  return {
    linhas,
    total: linhas.length,
    site: linhas.filter((l) => l.origem === 'site').length,
    whatsapp: linhas.filter((l) => l.origem === 'whatsapp').length,
    pendentes: linhas.filter((l) => l.situacao !== 'respondido').length,
  };
}

// ---------------------------------------------------------------- painel: acesso

const painelLigado = () => CFG.painelSenha.length >= 10;
const sessoes = new Map(); // token -> validade
const SESSAO_MS = 12 * 3600e3;

function senhaConfere(tentativa) {
  const a = crypto.createHash('sha256').update(String(tentativa)).digest();
  const b = crypto.createHash('sha256').update(CFG.painelSenha).digest();
  return crypto.timingSafeEqual(a, b);
}

function cookies(req) {
  const saida = {};
  for (const par of String(req.headers.cookie || '').split(';')) {
    const i = par.indexOf('=');
    if (i > 0) saida[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return saida;
}

function logado(req) {
  const t = cookies(req).painel;
  const validade = t && sessoes.get(t);
  if (!validade) return false;
  if (validade < Date.now()) {
    sessoes.delete(t);
    return false;
  }
  return true;
}

// Pedido que muda algo tem de vir da propria pagina do painel.
function mesmaOrigem(req) {
  const origem = req.headers.origin;
  if (!origem) return true; // navegador antigo: o cookie SameSite=Strict ja protege
  try {
    return new URL(origem).host === req.headers.host;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- painel: tela

const CSS_PAINEL = `
:root{color-scheme:light dark;--fundo:#f6f7f9;--cartao:#fff;--tinta:#16202a;--suave:#5b6875;--linha:#e3e7ec;--marca:#0b7a75;--alerta:#b3261e;--aviso:#8a5a00}
@media (prefers-color-scheme:dark){:root{--fundo:#11161b;--cartao:#1a2129;--tinta:#eef2f5;--suave:#9aa7b3;--linha:#2a343f;--marca:#4fd1c5;--alerta:#ff8a80;--aviso:#f2c14e}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--fundo);color:var(--tinta)}
main{max-width:960px;margin:0 auto;padding:24px 16px 64px}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:baseline;justify-content:space-between;margin-bottom:20px}
h1{font-size:1.35rem;margin:0}nav a,button.link{color:var(--suave);font-size:.9rem;margin-left:14px;background:none;border:0;cursor:pointer;text-decoration:underline;padding:0;font-family:inherit}
nav a[aria-current]{color:var(--tinta);font-weight:600;text-decoration:none}
.numeros{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:24px}
.numero{background:var(--cartao);border:1px solid var(--linha);border-radius:12px;padding:14px 16px}
.numero b{display:block;font-size:2rem;line-height:1.1;font-variant-numeric:tabular-nums}.numero span{color:var(--suave);font-size:.9rem}
.numero.pede b{color:var(--alerta)}
.lista{background:var(--cartao);border:1px solid var(--linha);border-radius:12px;overflow:hidden}
.item{display:grid;grid-template-columns:1fr auto;gap:4px 16px;padding:14px 16px;border-top:1px solid var(--linha)}.item:first-child{border-top:0}
.item strong{font-weight:600}.item small{color:var(--suave)}.item p{grid-column:1/-1;margin:2px 0 0;color:var(--suave);overflow-wrap:anywhere}
.selo{font-size:.78rem;padding:2px 8px;border-radius:999px;border:1px solid var(--linha);white-space:nowrap}
.selo.precisa{color:var(--alerta);border-color:currentColor}.selo.sem_resposta{color:var(--aviso);border-color:currentColor}
.acoes{grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}
.acoes a,.acoes button,form.entrar button{font:inherit;font-size:.9rem;padding:8px 14px;border-radius:8px;border:1px solid var(--linha);background:transparent;color:var(--tinta);cursor:pointer;text-decoration:none;min-height:40px}
.acoes a{background:var(--marca);border-color:var(--marca);color:#fff}@media (prefers-color-scheme:dark){.acoes a{color:#06201f}}
.vazio{padding:32px 16px;text-align:center;color:var(--suave)}
form.entrar{max-width:360px;margin:15vh auto 0;background:var(--cartao);border:1px solid var(--linha);border-radius:12px;padding:24px}
form.entrar label{display:block;font-weight:600;margin-bottom:6px}form.entrar input{width:100%;font:inherit;padding:10px 12px;border-radius:8px;border:1px solid var(--linha);background:var(--fundo);color:var(--tinta);margin-bottom:14px}
form.entrar button{width:100%;background:var(--marca);border-color:var(--marca);color:#fff}.erro{color:var(--alerta);margin:0 0 12px}
:focus-visible{outline:3px solid var(--marca);outline-offset:2px}
`;

function pagina(titulo, corpo) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(titulo)}</title><style>${CSS_PAINEL}</style></head><body><main>${corpo}</main></body></html>`;
}

function telaEntrar(erro) {
  return pagina(`Entrar · ${CFG.negocio}`, `<form class="entrar" method="post" action="/painel/entrar"><h1 style="margin-bottom:16px">${esc(CFG.negocio)}</h1>${erro ? `<p class="erro" role="alert">${esc(erro)}</p>` : ''}<label for="senha">Senha do painel</label><input id="senha" name="senha" type="password" autocomplete="current-password" required autofocus><button type="submit">Entrar</button></form>`);
}

const quandoFmt = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: CFG.fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const foneFmt = (n) => {
  const d = digitos(n).replace(/^55/, '');
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : `+${digitos(n)}`;
};
const ROTULO = { precisa: 'Precisa de você', sem_resposta: 'Sem resposta', respondido: 'Respondido' };

function telaPainel(p, dias) {
  const periodo = [7, 30].map((d) => `<a href="/painel?dias=${d}"${d === dias ? ' aria-current="page"' : ''}>${d} dias</a>`).join('');
  const itens = p.linhas
    .map((l) => {
      const pede = l.situacao !== 'respondido';
      const marcar = pede && !l.conversa ? `<form method="post" action="/painel/atendido"><input type="hidden" name="numero" value="${esc(l.numero)}"><button type="submit">Já falei com essa pessoa</button></form>` : '';
      return `<div class="item"><div><strong>${esc(l.nome || 'Sem nome')}</strong> <small>· ${esc(foneFmt(l.numero))}</small></div><span class="selo ${l.situacao}">${ROTULO[l.situacao]}</span><small>${l.origem === 'site' ? 'Veio do site' : 'Chamou no WhatsApp'} · ${esc(quandoFmt(l.quando))}</small><span></span>${l.assunto ? `<p>${esc(String(l.assunto).slice(0, 200))}</p>` : ''}${pede ? `<div class="acoes"><a href="https://wa.me/${esc(digitos(l.numero))}" target="_blank" rel="noopener">Abrir conversa</a>${marcar}</div>` : ''}</div>`;
    })
    .join('');
  return pagina(
    `Contatos · ${CFG.negocio}`,
    `<header><h1>${esc(CFG.negocio)} · contatos</h1><nav>${periodo}<form method="post" action="/painel/sair" style="display:inline"><button class="link" type="submit">Sair</button></form></nav></header>
<section class="numeros" aria-label="Resumo dos últimos ${dias} dias">
<div class="numero"><b>${p.total}</b><span>contatos em ${dias} dias</span></div>
<div class="numero"><b>${p.site}</b><span>vieram do site</span></div>
<div class="numero"><b>${p.whatsapp}</b><span>chamaram no WhatsApp</span></div>
<div class="numero${p.pendentes ? ' pede' : ''}"><b>${p.pendentes}</b><span>esperando resposta</span></div>
</section>
<section class="lista" aria-label="Contatos">${itens || '<div class="vazio">Nenhum contato neste período.</div>'}</section>`,
  );
}

// ---------------------------------------------------------------- arquivos da pagina

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

const SEGURANCA = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src https://www.google.com; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",
};

async function servirArquivo(req, res, caminho) {
  let rel;
  try {
    rel = decodeURIComponent(caminho);
  } catch {
    return false;
  }
  if (rel.endsWith('/')) rel += 'index.html';
  // Nada de arquivo escondido (.env, .git) nem de sair da pasta do site.
  if (rel.split('/').some((p) => p.startsWith('.'))) return false;
  let arq = path.resolve(CFG.site, '.' + rel);
  if (arq !== CFG.site && !arq.startsWith(CFG.site + path.sep)) return false;
  if (!path.extname(arq)) arq += '.html';
  const tipo = TIPOS[path.extname(arq).toLowerCase()];
  if (!tipo) return false;
  let conteudo;
  try {
    conteudo = await fs.readFile(arq);
  } catch {
    return false;
  }
  const html = tipo.startsWith('text/html');
  res.writeHead(200, { ...SEGURANCA, 'content-type': tipo, 'content-length': conteudo.length, 'cache-control': html ? 'no-cache' : 'public, max-age=3600' });
  res.end(req.method === 'HEAD' ? undefined : conteudo);
  return true;
}

// ---------------------------------------------------------------- HTTP

function lerCorpo(req, limite = 20000) {
  return new Promise((resolve, reject) => {
    let tamanho = 0;
    const pedacos = [];
    req.on('data', (p) => {
      tamanho += p.length;
      if (tamanho > limite) {
        reject(new Error('corpo grande demais'));
        req.destroy();
      } else pedacos.push(p);
    });
    req.on('end', () => resolve(Buffer.concat(pedacos).toString('utf8')));
    req.on('error', reject);
  });
}

// Aceita o formulario comum do navegador e JSON.
async function lerCampos(req) {
  const bruto = await lerCorpo(req);
  if (String(req.headers['content-type'] || '').includes('application/json')) {
    const j = JSON.parse(bruto);
    return j && typeof j === 'object' ? j : {};
  }
  return Object.fromEntries(new URLSearchParams(bruto));
}

function responder(res, status, corpo, extra = {}) {
  const json = typeof corpo !== 'string';
  res.writeHead(status, { ...SEGURANCA, 'content-type': json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'cache-control': 'no-store', ...extra });
  res.end(json ? JSON.stringify(corpo) : corpo);
}

const redirecionar = (res, para, extra = {}) => {
  res.writeHead(303, { location: para, 'cache-control': 'no-store', ...extra });
  res.end();
};

async function receberContato(req, res) {
  const querJson = String(req.headers.accept || '').includes('application/json') || String(req.headers['content-type'] || '').includes('application/json');
  const devolver = (status, corpo) => (querJson ? responder(res, status, corpo) : redirecionar(res, corpo.ok ? '/?enviado=1#contato' : `/?erro=${encodeURIComponent(corpo.erro)}#contato`));
  let campos;
  try {
    campos = await lerCampos(req);
  } catch {
    return devolver(400, { ok: false, erro: 'formato' });
  }
  // Campo-armadilha: gente nao ve, robo preenche. Finge que deu certo.
  if (campos.site) return devolver(200, { ok: true });

  const nome = limpar(campos.nome, 80);
  const numero = telefoneBR(campos.whatsapp);
  const interesse = limpar(campos.interesse, 300);
  if (nome.length < 2) return devolver(400, { ok: false, erro: 'nome' });
  if (!numero) return devolver(400, { ok: false, erro: 'whatsapp' });

  if (!passou(`ip:${ipDe(req)}`, CFG.porIpHora, 3600e3) || !passou('dia', CFG.porDia, 24 * 3600e3)) {
    log('contato recusado por limite, ip', ipDe(req));
    return devolver(429, { ok: false, erro: 'limite' });
  }

  const contato = { quando: Date.now(), nome, numero, interesse, atendido: false };
  const repetido = await emFila(async () => {
    const lista = await lerContatos();
    const ja = lista.some((c) => canonico(c.numero) === canonico(numero) && Date.now() - c.quando < 24 * 3600e3);
    if (!ja) {
      lista.push(contato);
      await gravarContatos(lista);
    }
    return ja;
  });
  devolver(200, { ok: true });
  if (repetido) return log('contato repetido em 24h, ignorado:', numero);
  log('contato do site:', numero);
  // Depois de responder a pessoa: planilha e agente nao podem atrasar a pagina.
  anotarNaPlanilha(contato);
  pedirPrimeiraMensagem(contato);
}

async function rotasDoPainel(req, res, caminho, url) {
  if (!painelLigado()) return responder(res, 404, pagina('Painel desligado', '<p class="vazio">O painel está desligado: defina PAINEL_SENHA (10 caracteres ou mais) no .env.</p>'));

  if (req.method === 'POST' && caminho === '/painel/entrar') {
    if (!passou(`entrar:${ipDe(req)}`, 8, 15 * 60e3)) return responder(res, 429, telaEntrar('Muitas tentativas. Espere 15 minutos.'));
    let campos = {};
    try {
      campos = await lerCampos(req);
    } catch {
      /* cai na senha errada */
    }
    if (!senhaConfere(campos.senha || '')) {
      log('painel: senha errada, ip', ipDe(req));
      return responder(res, 401, telaEntrar('Senha incorreta.'));
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessoes.set(token, Date.now() + SESSAO_MS);
    for (const [t, v] of sessoes) if (v < Date.now()) sessoes.delete(t);
    const seguro = String(req.headers['x-forwarded-proto'] || '') === 'https' ? '; Secure' : '';
    return redirecionar(res, '/painel', { 'set-cookie': `painel=${token}; Path=/painel; HttpOnly; SameSite=Strict; Max-Age=${SESSAO_MS / 1000}${seguro}` });
  }

  if (!logado(req)) return req.method === 'GET' ? responder(res, 401, telaEntrar('')) : responder(res, 401, { ok: false });

  if (req.method === 'GET' && caminho === '/painel') {
    const dias = Number(url.searchParams.get('dias')) === 30 ? 30 : 7;
    return responder(res, 200, telaPainel(await montarPainel(dias), dias));
  }
  if (req.method === 'POST' && !mesmaOrigem(req)) return responder(res, 403, { ok: false });
  if (req.method === 'POST' && caminho === '/painel/atendido') {
    const campos = await lerCampos(req).catch(() => ({}));
    const alvo = canonico(campos.numero);
    await emFila(async () => {
      const lista = await lerContatos();
      for (const c of lista) if (canonico(c.numero) === alvo) c.atendido = true;
      await gravarContatos(lista);
    });
    return redirecionar(res, '/painel');
  }
  if (req.method === 'POST' && caminho === '/painel/sair') {
    sessoes.delete(cookies(req).painel);
    return redirecionar(res, '/painel', { 'set-cookie': 'painel=; Path=/painel; HttpOnly; SameSite=Strict; Max-Age=0' });
  }
  return responder(res, 404, { ok: false });
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://x');
    const caminho = url.pathname;
    if (req.method === 'GET' && caminho === '/saude') return responder(res, 200, { ok: true, painel: painelLigado(), planilha: Boolean(CFG.planilhaUrl), agente: Boolean(CFG.agenteUrl && CFG.agenteSegredo && CFG.primeiraMensagem) });
    if (caminho === '/painel' || caminho.startsWith('/painel/')) return await rotasDoPainel(req, res, caminho, url);
    if (req.method === 'POST' && caminho === '/contato') return await receberContato(req, res);
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (await servirArquivo(req, res, caminho)) return;
      return responder(res, 404, pagina('Página não encontrada', '<p class="vazio">Página não encontrada. <a href="/">Voltar ao início</a></p>'));
    }
    responder(res, 405, { ok: false });
  } catch (e) {
    log('erro:', e?.message || e);
    if (!res.headersSent) responder(res, 500, { ok: false });
    else res.end();
  }
});

servidor.listen(CFG.porta, () => {
  log(`site "${CFG.negocio}" ouvindo na porta ${CFG.porta}`);
  log(painelLigado() ? 'painel ligado em /painel' : 'ATENCAO: painel desligado (PAINEL_SENHA vazia ou curta)');
  log(CFG.planilhaUrl ? 'formulario anota na planilha' : 'formulario sem planilha');
  log(CFG.agenteUrl && CFG.agenteSegredo && CFG.primeiraMensagem ? 'formulario pede a primeira mensagem ao agente' : 'formulario nao chama o agente');
});

for (const sinal of ['SIGTERM', 'SIGINT']) process.on(sinal, () => servidor.close(() => process.exit(0)));
