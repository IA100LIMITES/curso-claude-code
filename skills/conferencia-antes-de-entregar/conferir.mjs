// Conferencia antes da entrega: a parte que da para checar sem um celular na mao.
//
// Uso:
//   node conferir.mjs --url https://clinicasorriso.com.br --site ./site --conhecimento ./conhecimento.md --whatsapp 5531900000000
//
// --url           endereco publicado (obrigatorio)
// --site          pasta local com os arquivos da pagina (opcional, para procurar segredo e comparar preco)
// --conhecimento  conhecimento.md do agente (opcional, para comparar preco)
// --whatsapp      numero do negocio, com 55 e DDD (opcional, para conferir os botoes)
//
// Nao grava contato nenhum: o teste do formulario usa um telefone invalido de proposito.
// Sai com codigo 1 se algum item falhar.

import fs from 'node:fs/promises';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
if (!args.url) {
  console.log('Faltou --url. Exemplo: node conferir.mjs --url https://meucliente.com.br --site ./site --conhecimento ./conhecimento.md');
  process.exit(2);
}
const base = args.url.replace(/\/+$/, '');
const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(base);

const linhas = [];
const anotar = (estado, nome, detalhe = '') => linhas.push({ estado, nome, detalhe });
const passou = (nome) => anotar('ok', nome);
const falhou = (nome, detalhe) => anotar('falha', nome, detalhe);
const aviso = (nome, detalhe) => anotar('aviso', nome, detalhe);

async function pedir(caminho, opcoes = {}) {
  try {
    return await fetch(base + caminho, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...opcoes });
  } catch (e) {
    return { status: 0, erro: e.cause?.code || e.message, headers: new Headers(), text: async () => '' };
  }
}

// Todos os valores em reais de um texto, como numeros: "R$ 1.500,00" -> 1500
function precos(texto) {
  const achados = new Set();
  for (const m of String(texto).matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?/g)) {
    achados.add(Number(m[1].replace(/\./g, '')) + (m[2] ? Number(m[2]) / 100 : 0));
  }
  return achados;
}

async function arquivosDe(pasta) {
  const saida = [];
  for (const e of await fs.readdir(pasta, { withFileTypes: true })) {
    const p = path.join(pasta, e.name);
    if (e.isDirectory()) saida.push(...(await arquivosDe(p)));
    else saida.push(p);
  }
  return saida;
}

// ---------------------------------------------------------------- a pagina no ar

const inicio = await pedir('/');
const html = inicio.status === 200 ? await inicio.text() : '';
if (inicio.status === 200) passou('A página abre');
else falhou('A página abre', inicio.status ? `respondeu ${inicio.status}` : `não respondeu (${inicio.erro})`);

if (local) aviso('Cadeado (HTTPS)', 'endereço local: confira de novo depois de publicar');
else if (!base.startsWith('https://')) falhou('Cadeado (HTTPS)', 'o endereço informado não começa com https://');
else {
  if (inicio.status === 200) passou('Cadeado (HTTPS) válido');
  const semCadeado = await fetch(base.replace(/^https:/, 'http:') + '/', { redirect: 'manual', signal: AbortSignal.timeout(20000) }).catch(() => null);
  const para = semCadeado?.headers.get('location') || '';
  if (semCadeado && semCadeado.status >= 300 && semCadeado.status < 400 && para.startsWith('https://')) passou('Endereço sem cadeado leva para o com cadeado');
  else falhou('Endereço sem cadeado leva para o com cadeado', semCadeado ? `respondeu ${semCadeado.status}` : 'não respondeu');
}

if (html) {
  /<meta[^>]+name=["']viewport["']/i.test(html) ? passou('Página preparada para celular') : falhou('Página preparada para celular', 'falta a linha "viewport" no começo da página');
  const titulo = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() || '';
  titulo.length >= 10 ? passou(`Título da página: "${titulo}"`) : falhou('Título da página', 'vazio ou curto demais');
  /<meta[^>]+name=["']description["'][^>]+content=["'][^"']{30,}/i.test(html) ? passou('Descrição para o Google') : aviso('Descrição para o Google', 'falta ou é curta demais');
  const sobras = html.replace(/<script[\s\S]*?<\/script>/gi, '').match(/\[[^\]\n]{3,60}\]|lorem ipsum|00000-0000|xxxx/gi) || [];
  sobras.length ? falhou('Texto de modelo esquecido na página', [...new Set(sobras)].slice(0, 4).join(' · ')) : passou('Nenhum texto de modelo esquecido');

  // botoes de WhatsApp
  const zaps = [...html.matchAll(/href=["']https:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=)(\d+)([^"']*)["']/g)];
  if (!zaps.length) falhou('Botão de WhatsApp', 'nenhum link para o WhatsApp na página');
  else {
    const numeros = [...new Set(zaps.map((z) => z[1]))];
    if (numeros.length > 1) falhou('Botões de WhatsApp apontam para o mesmo número', numeros.join(', '));
    else if (args.whatsapp && numeros[0] !== String(args.whatsapp).replace(/\D/g, '')) falhou('Botão de WhatsApp com o número do negócio', `a página usa ${numeros[0]}`);
    else if (!/^55\d{10,11}$/.test(numeros[0])) falhou('Número do WhatsApp completo', `${numeros[0]} não tem 55 + DDD + número`);
    else passou(`Botões de WhatsApp apontam para ${numeros[0]}`);
    zaps.every((z) => /text=./.test(z[2])) ? passou('Botões abrem com a mensagem pronta') : falhou('Botões abrem com a mensagem pronta', 'há botão sem o texto inicial');
  }
}

// ---------------------------------------------------------------- formulario e painel

const invalido = await pedir('/contato', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ nome: 'Conferencia', whatsapp: '123' }) });
if (invalido.status === 400) passou('Formulário recusa telefone inválido');
else if (invalido.status === 404 || invalido.status === 405) aviso('Formulário', 'este site não tem o formulário da skill');
else falhou('Formulário recusa telefone inválido', `respondeu ${invalido.status || invalido.erro}`);

const painel = await pedir('/painel');
const htmlPainel = await painel.text();
if (painel.status === 401 && !/class="item"/.test(htmlPainel)) passou('Painel não mostra nada sem senha');
else if (painel.status === 404) aviso('Painel', 'desligado ou inexistente neste site');
else falhou('Painel não mostra nada sem senha', `respondeu ${painel.status || painel.erro}`);

const saude = await pedir('/saude');
if (saude.status === 200) {
  const s = JSON.parse(await saude.text());
  s.painel ? passou('Painel ligado') : aviso('Painel', 'desligado (PAINEL_SENHA vazia ou curta)');
  s.planilha ? passou('Formulário ligado na planilha') : aviso('Planilha', 'o formulário não anota em planilha');
  s.agente ? passou('Formulário ligado no agente (primeira mensagem)') : aviso('Agente', 'quem preenche o formulário não recebe mensagem');
}

for (const proibido of ['/.env', '/.git/config', '/dados/contatos.json', '/site.mjs', '/docker-compose.yml']) {
  const r = await pedir(proibido);
  if (r.status === 200) falhou(`Arquivo interno fora do alcance: ${proibido}`, 'está aberto para qualquer pessoa');
}
if (!linhas.some((l) => l.nome.startsWith('Arquivo interno'))) passou('Arquivos internos fora do alcance');

// ---------------------------------------------------------------- arquivos locais

if (args.site) {
  let arquivos = [];
  try {
    arquivos = await arquivosDe(args.site);
  } catch {
    falhou('Pasta da página', `não achei ${args.site}`);
  }
  const SEGREDO = /(AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9_-]{20,}|cal_live_[a-z0-9]{10,}|script\.google\.com\/macros\/s\/[\w-]{20,}|apikey\s*[:=]\s*["'][^"']{12,}|(senha|segredo|password|token)\s*[:=]\s*["'][^"']{6,})/i;
  const comSegredo = [];
  for (const a of arquivos) {
    if (!/\.(html?|js|css|json|txt|xml|svg)$/i.test(a)) continue;
    if (SEGREDO.test(await fs.readFile(a, 'utf8'))) comSegredo.push(path.relative(args.site, a));
  }
  const escondidos = arquivos.filter((a) => path.basename(a).startsWith('.')).map((a) => path.relative(args.site, a));
  comSegredo.length ? falhou('Nenhuma senha ou chave nos arquivos da página', comSegredo.join(', ')) : passou('Nenhuma senha ou chave nos arquivos da página');
  if (escondidos.length) aviso('Arquivo escondido na pasta da página', escondidos.join(', '));
  const pesadas = [];
  for (const a of arquivos) if (/\.(png|jpe?g|webp|avif|gif)$/i.test(a) && (await fs.stat(a)).size > 400 * 1024) pesadas.push(path.relative(args.site, a));
  pesadas.length ? aviso('Imagem pesada (mais de 400 KB)', pesadas.join(', ')) : passou('Nenhuma imagem pesada');
}

if (args.conhecimento) {
  let conhecimento = '';
  try {
    conhecimento = await fs.readFile(args.conhecimento, 'utf8');
  } catch {
    falhou('Conhecimento do agente', `não achei ${args.conhecimento}`);
  }
  if (conhecimento && html) {
    const sabidos = precos(conhecimento);
    const sobrando = [...precos(html.replace(/<script[\s\S]*?<\/script>/gi, ''))].filter((p) => !sabidos.has(p));
    sobrando.length
      ? falhou('Preços da página iguais aos do agente', `a página mostra ${sobrando.map((p) => 'R$ ' + p.toLocaleString('pt-BR')).join(', ')} e o conhecimento não tem esse valor`)
      : passou('Preços da página iguais aos do agente');
  }
}

// ---------------------------------------------------------------- resultado

const SINAL = { ok: 'ok    ', falha: 'FALHA ', aviso: 'aviso ' };
for (const l of linhas) console.log(`${SINAL[l.estado]}${l.nome}${l.detalhe ? ' -> ' + l.detalhe : ''}`);
const nFalhas = linhas.filter((l) => l.estado === 'falha').length;
const nAvisos = linhas.filter((l) => l.estado === 'aviso').length;
console.log(`\n${nFalhas ? `${nFalhas} falha(s): não entregue ainda.` : 'Nenhuma falha na parte automática.'}${nAvisos ? ` ${nAvisos} aviso(s) para olhar.` : ''}`);
console.log('Falta a parte que só um celular faz: veja a lista na skill.');
process.exitCode = nFalhas ? 1 : 0; // sem process.exit: no Windows ele derruba o Node com conexao ainda fechando
