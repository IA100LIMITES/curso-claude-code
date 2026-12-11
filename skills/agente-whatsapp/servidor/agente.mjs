// Agente de WhatsApp — servidor.
//
// Um arquivo so, sem dependencias: roda com "node agente.mjs" (Node 20+).
// Recebe as mensagens do Evolution API por webhook, junta o que o cliente
// mandou nos ultimos segundos, pergunta ao modelo de IA e responde.
//
// O que ele faz alem de responder:
//   - ignora grupo, status e canal;
//   - modo de teste: com SO_ESTES_NUMEROS preenchido, so responde a esses;
//   - se o dono responde pelo celular, o agente se cala naquela conversa
//     por PAUSA_HORAS (o dono escreve #voltar para devolver, #pausar para calar);
//   - se o modelo escreve [HUMANO], a conversa e pausada e o dono e avisado;
//   - se a IA falha, o cliente nao recebe mensagem de erro: o dono e avisado;
//   - anota cada contato novo em dados/leads.csv.
//
// O prompt (config/prompt.md) e o conhecimento (config/conhecimento.md) sao
// relidos a cada resposta: da para editar sem reiniciar.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const env = process.env;

function digitos(v) {
  return String(v || '').replace(/\D/g, '');
}
// Celular do Brasil aparece com e sem o nono digito (5531911110001 e 553111110001
// sao o mesmo aparelho; o WhatsApp costuma entregar sem). Compara sempre sem ele.
function canonico(v) {
  const n = digitos(v);
  return n.length === 13 && n.startsWith('55') && n[4] === '9' ? n.slice(0, 4) + n.slice(5) : n;
}
function lista(v) {
  return String(v || '')
    .split(/[,;]+/)
    .map(canonico)
    .filter(Boolean);
}

const CFG = {
  porta: Number(env.PORTA || 3000),
  evoUrl: (env.EVOLUTION_URL || 'http://evolution-api:8080').replace(/\/+$/, ''),
  evoChave: env.EVOLUTION_CHAVE || '',
  instancia: env.INSTANCIA || 'agente',
  provedor: (env.PROVEDOR || 'gemini').toLowerCase(),
  iaChave: env.IA_CHAVE || '',
  iaUrl: (env.IA_URL || '').replace(/\/+$/, ''),
  modelo: env.MODELO || '',
  esperaMs: Number(env.ESPERA_SEGUNDOS || 10) * 1000,
  pausaMs: Number(env.PAUSA_HORAS || 6) * 3600 * 1000,
  soEstes: lista(env.SO_ESTES_NUMEROS),
  avisar: digitos(env.AVISAR_NUMERO),
  historico: Number(env.HISTORICO_MENSAGENS || 30),
  dados: env.PASTA_DADOS || '/dados',
  config: env.PASTA_CONFIG || '/config',
  // Primeira mensagem a quem pediu contato no formulario do site. Vazio = desligado.
  iniciarSegredo: env.INICIAR_SEGREDO || '',
  iniciarPorHora: Number(env.INICIAR_POR_HORA || 20),
};

const MARCA_HUMANO = '[HUMANO]';

function log(...a) {
  console.log(new Date().toISOString(), ...a);
}

// ---------------------------------------------------------------- armazenamento

const pastaConversas = () => path.join(CFG.dados, 'conversas');

async function lerConversa(numero) {
  try {
    const bruto = await fs.readFile(path.join(pastaConversas(), `${numero}.json`), 'utf8');
    return JSON.parse(bruto);
  } catch {
    return { numero, nome: '', mensagens: [], pausadoAte: 0 };
  }
}

// O mesmo celular pode aparecer com e sem o nono digito. Se ja existe conversa
// guardada num dos dois formatos, e nela que a mensagem entra.
async function numeroDaConversa(numero) {
  const sem = canonico(numero);
  const com = sem.length === 12 && sem.startsWith('55') ? sem.slice(0, 4) + '9' + sem.slice(4) : sem;
  for (const n of new Set([numero, sem, com])) {
    try {
      await fs.access(path.join(pastaConversas(), `${n}.json`));
      return n;
    } catch {
      /* tenta o proximo formato */
    }
  }
  return numero;
}

async function gravarConversa(c) {
  await fs.mkdir(pastaConversas(), { recursive: true });
  // Guarda o dobro do que vai para o modelo: sobra para o dono ler depois.
  c.mensagens = c.mensagens.slice(-CFG.historico * 2);
  const arq = path.join(pastaConversas(), `${c.numero}.json`);
  await fs.writeFile(`${arq}.tmp`, JSON.stringify(c, null, 2));
  await fs.rename(`${arq}.tmp`, arq);
}

function csv(v) {
  return `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
}

async function anotarLead(numero, nome, primeira) {
  const arq = path.join(CFG.dados, 'leads.csv');
  let existe = true;
  try {
    await fs.access(arq);
  } catch {
    existe = false;
  }
  const linha = [new Date().toISOString(), numero, nome, primeira].map(csv).join(',') + '\n';
  await fs.mkdir(CFG.dados, { recursive: true });
  await fs.appendFile(arq, (existe ? '' : 'quando,numero,nome,primeira_mensagem\n') + linha);
}

async function lerConfig(nome) {
  try {
    return (await fs.readFile(path.join(CFG.config, nome), 'utf8')).trim();
  } catch {
    return '';
  }
}

// Uma fila por conversa: duas mensagens do mesmo cliente nunca gravam ao mesmo tempo.
const filas = new Map();
function naFila(numero, tarefa) {
  const anterior = filas.get(numero) || Promise.resolve();
  const proxima = anterior.then(tarefa).catch((e) => log('erro na conversa', numero, e?.message || e));
  filas.set(numero, proxima);
  proxima.finally(() => {
    if (filas.get(numero) === proxima) filas.delete(numero);
  });
  return proxima;
}

// ---------------------------------------------------------------- Evolution

const enviadas = new Set(); // ids das mensagens que o proprio agente mandou
const textosRecentes = new Map(); // texto -> quando, para o webhook que chega antes do id

function lembrarEnvio(id, numero, texto) {
  if (id) {
    enviadas.add(id);
    if (enviadas.size > 2000) enviadas.delete(enviadas.values().next().value);
  }
  // Sem o nono digito: o envio sai para 5531911110001 e o eco volta como 553111110001.
  textosRecentes.set(`${canonico(numero)}|${texto}`, Date.now());
  for (const [k, t] of textosRecentes) if (Date.now() - t > 120000) textosRecentes.delete(k);
}

function foiOAgente(id, numero, texto) {
  if (id && enviadas.has(id)) return true;
  const t = textosRecentes.get(`${canonico(numero)}|${texto}`);
  return Boolean(t && Date.now() - t < 120000);
}

async function enviarTexto(destino, texto) {
  const numero = digitos(destino.split('@')[0]);
  // Registra antes de enviar: o webhook do proprio envio pode chegar primeiro.
  lembrarEnvio('', numero, texto);
  const r = await fetch(`${CFG.evoUrl}/message/sendText/${encodeURIComponent(CFG.instancia)}`, {
    method: 'POST',
    signal: AbortSignal.timeout(30000),
    headers: { 'content-type': 'application/json', apikey: CFG.evoChave },
    body: JSON.stringify({ number: destino, text: texto, delay: Math.min(4000, 600 + texto.length * 25) }),
  });
  const corpo = await r.text();
  if (!r.ok) throw new Error(`Evolution ${r.status}: ${corpo.slice(0, 300)}`);
  try {
    lembrarEnvio(JSON.parse(corpo)?.key?.id, numero, texto);
  } catch {
    /* resposta sem JSON: o registro por texto ja cobre */
  }
}

let ultimoAviso = 0;
async function avisarDono(texto, { limitar = false } = {}) {
  if (!CFG.avisar) return;
  if (limitar) {
    if (Date.now() - ultimoAviso < 3600 * 1000) return;
    ultimoAviso = Date.now();
  }
  try {
    await enviarTexto(CFG.avisar, texto);
  } catch (e) {
    log('nao consegui avisar o dono:', e.message);
  }
}

// ---------------------------------------------------------------- IA

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Junta falas seguidas do mesmo lado e garante que a primeira e do cliente.
function emTurnos(mensagens) {
  const turnos = [];
  for (const m of mensagens) {
    const lado = m.papel === 'cliente' ? 'user' : 'assistant';
    const texto = m.papel === 'humano' ? `(resposta da equipe) ${m.texto}` : m.texto;
    const ultimo = turnos[turnos.length - 1];
    if (ultimo && ultimo.lado === lado) ultimo.texto += `\n${texto}`;
    else turnos.push({ lado, texto });
  }
  while (turnos.length && turnos[0].lado !== 'user') turnos.shift();
  return turnos;
}

// Uma chamada HTTP ao modelo, com tres tentativas. Quem repete e a chamada, nunca
// a rodada inteira: uma ferramenta ja executada nao roda de novo.
async function postIA(url, headers, corpo) {
  let ultimoErro;
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(60000),
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(corpo),
      });
      const texto = await r.text();
      if (r.ok) return JSON.parse(texto);
      ultimoErro = Object.assign(new Error(`IA ${r.status}: ${texto.slice(0, 300)}`), { status: r.status });
      // Chave errada ou pedido invalido nao melhora tentando de novo.
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) {
      ultimoErro = e;
    }
    if (tentativa < 3) await dormir(3000);
  }
  throw ultimoErro;
}

const MAX_RODADAS = 4; // quantas vezes o modelo pode usar ferramentas numa resposta

async function conversarGemini(sistema, turnos, ferramentas, executar) {
  const modelo = CFG.modelo || 'gemini-3.5-flash-lite';
  const base = CFG.iaUrl || 'https://generativelanguage.googleapis.com/v1beta';
  const contents = turnos.map((t) => ({ role: t.lado === 'user' ? 'user' : 'model', parts: [{ text: t.texto }] }));
  const corpo = {
    systemInstruction: { parts: [{ text: sistema }] },
    contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 1500 },
  };
  if (ferramentas.length) {
    corpo.tools = [{ functionDeclarations: ferramentas.map((f) => ({ name: f.nome, description: f.descricao, parameters: f.paraIA })) }];
  }
  for (let rodada = 0; rodada <= MAX_RODADAS; rodada++) {
    const json = await postIA(`${base}/models/${encodeURIComponent(modelo)}:generateContent`, { 'x-goog-api-key': CFG.iaChave }, corpo);
    const conteudo = json?.candidates?.[0]?.content || { role: 'model', parts: [] };
    const partes = conteudo.parts || [];
    const chamadas = partes.filter((p) => p.functionCall);
    if (!chamadas.length || rodada === MAX_RODADAS) return partes.map((p) => p.text || '').join('').trim();
    // O turno do modelo volta inteiro, do jeito que veio (ele traz assinaturas que a API exige de volta).
    contents.push(conteudo);
    const respostas = [];
    for (const c of chamadas) {
      const resultado = await executar(c.functionCall.name, c.functionCall.args || {});
      respostas.push({ functionResponse: { name: c.functionCall.name, response: resultado } });
    }
    contents.push({ role: 'user', parts: respostas });
  }
  return '';
}

// OpenRouter e qualquer servico no formato "chat completions".
async function conversarCompativel(sistema, turnos, ferramentas, executar) {
  if (!CFG.modelo) throw new Error('MODELO vazio no .env');
  const base = CFG.iaUrl || 'https://openrouter.ai/api/v1';
  const messages = [{ role: 'system', content: sistema }, ...turnos.map((t) => ({ role: t.lado, content: t.texto }))];
  const corpo = { model: CFG.modelo, temperature: 0.6, max_tokens: 1500, messages };
  if (ferramentas.length) {
    corpo.tools = ferramentas.map((f) => ({ type: 'function', function: { name: f.nome, description: f.descricao, parameters: f.paraIA } }));
  }
  for (let rodada = 0; rodada <= MAX_RODADAS; rodada++) {
    const json = await postIA(`${base}/chat/completions`, { authorization: `Bearer ${CFG.iaChave}` }, corpo);
    const msg = json?.choices?.[0]?.message || {};
    const chamadas = msg.tool_calls || [];
    if (!chamadas.length || rodada === MAX_RODADAS) return String(msg.content || '').trim();
    messages.push(msg);
    for (const c of chamadas) {
      let args = {};
      try {
        args = JSON.parse(c.function?.arguments || '{}');
      } catch {
        /* argumentos ilegiveis: a ferramenta responde com o erro de campo faltando */
      }
      const resultado = await executar(c.function?.name, args);
      messages.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(resultado) });
    }
  }
  return '';
}

async function perguntarIA(sistema, turnos, ferramentas = [], executar = async () => ({ erro: 'sem ferramentas' })) {
  const conversar = CFG.provedor === 'gemini' ? conversarGemini : conversarCompativel;
  const texto = await conversar(sistema, turnos, ferramentas, executar);
  if (!texto) throw new Error('a IA devolveu resposta vazia');
  return texto;
}

// ---------------------------------------------------------------- ferramentas
//
// config/ferramentas.json e uma lista. Cada ferramenta e uma chamada HTTP que o
// modelo pode decidir fazer no meio da conversa:
//
//   { "nome": "anotar_lead", "descricao": "...", "parametros": { JSON Schema },
//     "metodo": "POST", "url": "https://...", "cabecalhos": {}, "consulta": {}, "corpo": {},
//     "avisar_dono": "texto opcional, enviado ao dono quando a chamada da certo" }
//
// Em url, cabecalhos, consulta, corpo e avisar_dono:
//   {campo}         vira o valor que o modelo passou, ou um dado da conversa:
//                   {numero}, {nome_contato}, {hoje}, {agora}
//   ${SEGREDO_X}    vira a variavel SEGREDO_X do .env (a chave nunca fica neste arquivo
//                   e o modelo nunca a ve)
// Sem "corpo", um POST manda os campos do modelo mais numero e nome_contato.
//
// Duas travas opcionais em cada parametro, conferidas aqui antes da chamada (o modelo
// nao as ve). Existem porque modelo pequeno "completa" o que falta:
//   "formato": "expressao regular"   o valor precisa bater, senao a chamada nao sai
//   "do_cliente": true               o valor precisa estar escrito numa mensagem do cliente
//                                    (use em e-mail, CPF, codigo de pedido: o que nao se inventa)

const NOME_FERRAMENTA = /^[a-z][a-z0-9_]{1,40}$/;

async function lerFerramentas() {
  const bruto = await lerConfig('ferramentas.json');
  if (!bruto) return [];
  let listaF;
  try {
    listaF = JSON.parse(bruto);
  } catch (e) {
    log('ferramentas.json com erro de formato, ignorado:', e.message);
    return [];
  }
  if (!Array.isArray(listaF)) return [];
  return listaF.filter((f) => {
    // O endereco pode vir inteiro de um segredo (${SEGREDO_X}): confere depois de trocar.
    const urlReal = String(f?.url || '').replace(/\$\{(SEGREDO_[A-Z0-9_]+)\}/g, (_, n) => env[n] || '');
    const ok = f && NOME_FERRAMENTA.test(f.nome || '') && /^https?:\/\//.test(urlReal) && f.descricao;
    if (!ok) log('ferramenta ignorada (nome invalido, sem descricao, ou url vazia; confira o segredo no .env):', f?.nome);
    return ok;
  }).map((f) => {
    const parametros = f.parametros || { type: 'object', properties: {} };
    return { ...f, parametros, paraIA: semTravas(parametros) };
  });
}

// O que vai para o modelo e JSON Schema puro: as travas ficam so aqui.
function semTravas(esquema) {
  if (Array.isArray(esquema)) return esquema.map(semTravas);
  if (!esquema || typeof esquema !== 'object') return esquema;
  const saida = {};
  for (const [k, v] of Object.entries(esquema)) {
    if (k === 'formato' || k === 'do_cliente') continue;
    saida[k] = semTravas(v);
  }
  return saida;
}

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function preencher(modelo, valores, { paraUrl = false } = {}) {
  if (typeof modelo === 'string') {
    const inteiro = modelo.match(/^\{([a-z0-9_]+)\}$/i);
    if (inteiro && !paraUrl) return valores[inteiro[1]]; // mantem numero, booleano, objeto
    const segredo = modelo.match(/^\$\{(SEGREDO_[A-Z0-9_]+)\}$/);
    if (segredo && !paraUrl) {
      const v = env[segredo[1]] || '';
      return /^\d+$/.test(v) ? Number(v) : v; // um id so de digitos vai como numero
    }
    return modelo
      .replace(/\$\{(SEGREDO_[A-Z0-9_]+)\}/g, (_, n) => env[n] || '')
      .replace(/\{([a-z0-9_]+)\}/gi, (_, n) => {
        const v = valores[n] ?? '';
        return paraUrl ? encodeURIComponent(String(v)) : String(v);
      });
  }
  if (Array.isArray(modelo)) return modelo.map((m) => preencher(m, valores));
  if (modelo && typeof modelo === 'object') {
    const saida = {};
    for (const [k, v] of Object.entries(modelo)) {
      const p = preencher(v, valores);
      if (p !== undefined && p !== '') saida[k] = p;
    }
    return saida;
  }
  return modelo;
}

function criarExecutor(ferramentas, conversa) {
  const usadas = [];
  const executar = async (nome, args) => {
    const f = ferramentas.find((x) => x.nome === nome);
    if (!f) return { ok: false, erro: `ferramenta "${nome}" nao existe` };
    const faltando = (f.parametros.required || []).filter((c) => args[c] === undefined || args[c] === '');
    if (faltando.length) return { ok: false, erro: `faltou informar: ${faltando.join(', ')}` };

    // Travas: formato do valor, e dado que so vale se o cliente escreveu.
    const ditoPeloCliente = semAcento(conversa.mensagens.filter((m) => m.papel === 'cliente').map((m) => m.texto).join('\n'));
    for (const [campo, def] of Object.entries(f.parametros.properties || {})) {
      const valor = args[campo];
      if (valor === undefined || valor === '' || !def) continue;
      if (def.formato) {
        let bate = true;
        try {
          bate = new RegExp(def.formato).test(String(valor));
        } catch {
          log('ferramenta', nome, `formato invalido no campo ${campo}, ignorado`);
        }
        if (!bate) {
          log('ferramenta', nome, `recusada (${campo} fora do formato)`);
          return { ok: false, erro: `"${campo}" esta fora do formato esperado. ${def.description || ''} Corrija e chame de novo.` };
        }
      }
      if (def.do_cliente && !ditoPeloCliente.includes(semAcento(valor))) {
        log('ferramenta', nome, `recusada (${campo} nao veio do cliente)`);
        return { ok: false, erro: `"${campo}" nao foi escrito pelo cliente nesta conversa. Nao invente: pergunte ao cliente e so chame de novo depois que ele responder.` };
      }
    }

    const agora = new Date();
    const valores = {
      ...args,
      numero: conversa.numero,
      nome_contato: conversa.nome || '',
      agora: agora.toISOString(),
      hoje: agora.toLocaleDateString('sv-SE', { timeZone: env.TZ || 'America/Sao_Paulo' }),
    };
    const metodo = String(f.metodo || 'POST').toUpperCase();
    let url = preencher(f.url, valores, { paraUrl: true });
    const consulta = preencher(f.consulta || {}, valores);
    const qs = new URLSearchParams(Object.entries(consulta).map(([k, v]) => [k, String(v)])).toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
    const cabecalhos = preencher(f.cabecalhos || {}, valores);
    const temCorpo = metodo !== 'GET' && metodo !== 'DELETE';
    const corpo = temCorpo ? (f.corpo ? preencher(f.corpo, valores) : { ...args, numero: conversa.numero, nome_contato: conversa.nome || '' }) : undefined;

    let resultado;
    try {
      const r = await fetch(url, {
        method: metodo,
        signal: AbortSignal.timeout(20000),
        headers: { ...(temCorpo ? { 'content-type': 'application/json' } : {}), ...cabecalhos },
        body: temCorpo ? JSON.stringify(corpo) : undefined,
      });
      const texto = (await r.text()).slice(0, 8000);
      let dados = texto;
      try {
        dados = JSON.parse(texto);
      } catch {
        /* resposta em texto puro */
      }
      resultado = { ok: r.ok, status: r.status, resposta: dados };
    } catch (e) {
      resultado = { ok: false, erro: `nao consegui falar com o sistema: ${e.message}` };
    }
    usadas.push({ nome, ok: resultado.ok });
    log('ferramenta', nome, resultado.ok ? 'ok' : `falhou (${resultado.status || resultado.erro})`);
    if (resultado.ok && f.avisar_dono) await avisarDono(String(preencher(f.avisar_dono, valores)));
    return resultado;
  };
  return { executar, usadas };
}

async function montarSistema(conversa, temFerramentas = false) {
  const prompt = (await lerConfig('prompt.md')) || 'Voce e um atendente educado. Responda em portugues do Brasil, de forma curta.';
  const conhecimento = await lerConfig('conhecimento.md');
  const agora = new Date().toLocaleString('pt-BR', { timeZone: env.TZ || 'America/Sao_Paulo', dateStyle: 'full', timeStyle: 'short' });
  return [
    prompt,
    conhecimento ? `# O QUE VOCE SABE DA EMPRESA\n\n${conhecimento}` : '',
    '# REGRAS DO CANAL',
    '- Voce conversa pelo WhatsApp: mensagens curtas, sem titulos, sem tabelas, sem markdown.',
    '- Cumprimente so na primeira mensagem da conversa. Depois, va direto ao assunto.',
    '- Se nao souber, nao invente: diga que vai confirmar com a equipe.',
    `- Quando a pessoa pedir para falar com alguem, reclamar, ou o assunto sair do que voce sabe, termine a resposta com ${MARCA_HUMANO}. A equipe assume a conversa a partir dai.`,
    temFerramentas
      ? '- Voce tem ferramentas. So diga que anotou, marcou ou consultou algo depois de a ferramenta responder que deu certo. Se ela falhar, diga que vai confirmar com a equipe e termine com ' + MARCA_HUMANO + '. Nunca mostre ao cliente dados tecnicos da ferramenta.'
      : '',
    `- Agora e ${agora}.`,
    conversa.nome ? `- O nome do contato no WhatsApp e "${conversa.nome}".` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

// ---------------------------------------------------------------- conversa

const pendentes = new Map(); // numero -> { timer, destino }

function agendarResposta(numero, destino) {
  const p = pendentes.get(numero);
  if (p) clearTimeout(p.timer);
  const timer = setTimeout(() => {
    pendentes.delete(numero);
    naFila(numero, () => responder(numero, destino));
  }, CFG.esperaMs);
  pendentes.set(numero, { timer, destino });
}

async function responder(numero, destino) {
  const conversa = await lerConversa(numero);
  if (conversa.pausadoAte > Date.now()) return;
  const ultima = conversa.mensagens[conversa.mensagens.length - 1];
  if (!ultima || ultima.papel !== 'cliente') return;

  const turnos = emTurnos(conversa.mensagens.slice(-CFG.historico));
  let resposta;
  try {
    const ferramentas = await lerFerramentas();
    const { executar } = criarExecutor(ferramentas, conversa);
    resposta = await perguntarIA(await montarSistema(conversa, ferramentas.length > 0), turnos, ferramentas, executar);
  } catch (e) {
    log('IA falhou para', numero, '-', e.message);
    await avisarDono(`Seu agente nao conseguiu responder ${numero}. Motivo: ${e.message.slice(0, 200)}`, { limitar: true });
    return;
  }

  const pedeHumano = resposta.includes(MARCA_HUMANO);
  const limpa = resposta.split(MARCA_HUMANO).join('').trim();

  // Paragrafos viram mensagens separadas, no maximo quatro.
  const partes = limpa.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const blocos = partes.length > 4 ? [...partes.slice(0, 3), partes.slice(3).join('\n\n')] : partes;
  for (const bloco of blocos) await enviarTexto(destino, bloco);

  if (limpa) conversa.mensagens.push({ papel: 'agente', texto: limpa, quando: Date.now() });
  if (pedeHumano) {
    conversa.pausadoAte = Date.now() + CFG.pausaMs;
    await avisarDono(`Precisa de voce: ${conversa.nome || numero} (${numero}). Ultima mensagem: "${ultima.texto.slice(0, 200)}". O agente parou nessa conversa; escreva #voltar nela para devolver.`);
  }
  await gravarConversa(conversa);
  log('respondi', numero, pedeHumano ? '(passou para humano)' : '');
}

function textoDaMensagem(m) {
  if (!m) return '';
  if (m.conversation) return m.conversation;
  if (m.extendedTextMessage?.text) return m.extendedTextMessage.text;
  if (m.imageMessage) return m.imageMessage.caption ? `[imagem] ${m.imageMessage.caption}` : '[o cliente mandou uma imagem]';
  if (m.videoMessage) return m.videoMessage.caption ? `[video] ${m.videoMessage.caption}` : '[o cliente mandou um video]';
  if (m.audioMessage) return '[o cliente mandou um audio; voce nao ouve audio, peca com gentileza para escrever]';
  if (m.documentMessage || m.documentWithCaptionMessage) return '[o cliente mandou um documento]';
  if (m.locationMessage) return '[o cliente mandou uma localizacao]';
  if (m.contactMessage) return '[o cliente mandou um contato]';
  return '';
}

const vistos = new Set();
function jaVi(id) {
  if (!id) return false;
  if (vistos.has(id)) return true;
  vistos.add(id);
  if (vistos.size > 5000) vistos.delete(vistos.values().next().value);
  return false;
}

async function tratar(dado) {
  const chave = dado?.key || {};
  const jid = String(chave.remoteJid || '');
  if (!jid || jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return;

  // O WhatsApp as vezes entrega um identificador (@lid) no lugar do numero.
  const jidNumero = [chave.remoteJidAlt, chave.senderPn, dado.senderPn, jid].find((j) => String(j || '').endsWith('@s.whatsapp.net'));
  const destino = jidNumero || jid;
  let numero = digitos(destino.split('@')[0]);
  if (!numero) return;

  const texto = textoDaMensagem(dado.message).trim();
  if (!texto) return;

  // Modo de teste vale para os dois lados: fora da lista, nada e lido nem gravado,
  // nem o que o dono escreve pelo celular.
  const canon = canonico(numero);
  if (CFG.soEstes.length && !CFG.soEstes.includes(canon)) return;
  numero = await numeroDaConversa(numero);

  if (chave.fromMe) {
    if (foiOAgente(chave.id, numero, texto)) return;
    if (jaVi(chave.id)) return;
    // O dono escreveu pelo celular: ele assume a conversa.
    await naFila(numero, async () => {
      const c = await lerConversa(numero);
      const comando = texto.toLowerCase();
      if (comando === '#voltar') {
        c.pausadoAte = 0;
        log('dono devolveu', numero);
      } else {
        c.pausadoAte = Date.now() + CFG.pausaMs;
        if (comando !== '#pausar') c.mensagens.push({ papel: 'humano', texto, quando: Date.now() });
        log('dono assumiu', numero);
      }
      const p = pendentes.get(numero);
      if (p && c.pausadoAte) {
        clearTimeout(p.timer);
        pendentes.delete(numero);
      }
      await gravarConversa(c);
    });
    return;
  }

  if (jaVi(chave.id)) return;
  if (canon === canonico(CFG.avisar) && !CFG.soEstes.includes(canon)) return; // o dono nao e cliente

  await naFila(numero, async () => {
    const c = await lerConversa(numero);
    const primeira = c.mensagens.length === 0;
    if (dado.pushName) c.nome = dado.pushName;
    c.mensagens.push({ papel: 'cliente', texto, quando: Date.now() });
    await gravarConversa(c);
    if (primeira) await anotarLead(numero, c.nome, texto).catch((e) => log('leads.csv:', e.message));
    if (c.pausadoAte > Date.now()) {
      log('recebi de', numero, '- calado: conversa com a equipe ate', new Date(c.pausadoAte).toISOString(), '(#voltar devolve)');
      return;
    }
    log('recebi de', numero);
    agendarResposta(numero, destino);
  });
}

// ---------------------------------------------------------------- primeira mensagem
//
// O agente so escreve primeiro a quem acabou de pedir contato no formulario do
// site (POST /iniciar, com o segredo). Isto nao e disparo: uma pessoa por pedido,
// com teto por hora, e nunca para quem ja esta conversando.

const iniciadas = []; // horarios dos ultimos envios

async function iniciarConversa({ numero: bruto, nome, interesse, texto }) {
  const numero = digitos(bruto);
  const fala = String(texto || '').trim().slice(0, 600);
  if (!/^55\d{10,11}$/.test(numero)) return { ok: false, motivo: 'numero_invalido' };
  if (!fala) return { ok: false, motivo: 'sem_texto' };
  if (CFG.soEstes.length && !CFG.soEstes.includes(canonico(numero))) return { ok: false, motivo: 'modo_de_teste' };
  if (canonico(numero) === canonico(CFG.avisar)) return { ok: false, motivo: 'numero_do_dono' };

  const agora = Date.now();
  while (iniciadas.length && agora - iniciadas[0] > 3600 * 1000) iniciadas.shift();
  if (iniciadas.length >= CFG.iniciarPorHora) {
    await avisarDono(`O formulario do site passou de ${CFG.iniciarPorHora} pedidos em uma hora. Parei de mandar a primeira mensagem; os contatos continuam chegando no painel.`, { limitar: true });
    return { ok: false, motivo: 'limite_por_hora' };
  }

  let saida = { ok: false, motivo: 'erro' };
  await naFila(numero, async () => {
    const c = await lerConversa(await numeroDaConversa(numero));
    if (c.mensagens.length) {
      saida = { ok: false, motivo: 'ja_conversando' };
      return;
    }
    try {
      await enviarTexto(numero, fala);
    } catch (e) {
      log('primeira mensagem falhou para', numero, '-', e.message);
      saida = { ok: false, motivo: 'envio_falhou' };
      return;
    }
    iniciadas.push(Date.now());
    c.nome = c.nome || String(nome || '').slice(0, 80);
    // O modelo precisa saber de onde a pessoa veio: entra como contexto, do lado dela.
    const contexto = `[Esta pessoa preencheu o formulario do site e pediu contato. Nome: ${String(nome || 'nao informado').slice(0, 80)}. O que procura: ${String(interesse || 'nao informado').slice(0, 300)}.]`;
    c.mensagens.push({ papel: 'cliente', texto: contexto, quando: Date.now() });
    c.mensagens.push({ papel: 'agente', texto: fala, quando: Date.now() });
    await gravarConversa(c);
    log('primeira mensagem para', numero, '(veio do site)');
    saida = { ok: true };
  });
  return saida;
}

// ---------------------------------------------------------------- HTTP

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let tamanho = 0;
    const pedacos = [];
    req.on('data', (p) => {
      tamanho += p.length;
      if (tamanho > 5 * 1024 * 1024) {
        reject(new Error('corpo grande demais'));
        req.destroy();
      } else pedacos.push(p);
    });
    req.on('end', () => resolve(Buffer.concat(pedacos).toString('utf8')));
    req.on('error', reject);
  });
}

const servidor = http.createServer(async (req, res) => {
  const caminho = (req.url || '/').split('?')[0];
  if (req.method === 'GET' && caminho === '/saude') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, instancia: CFG.instancia, modoTeste: CFG.soEstes.length > 0 }));
    return;
  }
  if (req.method === 'POST' && caminho.startsWith('/webhook')) {
    let corpo;
    try {
      corpo = JSON.parse(await lerCorpo(req));
    } catch {
      res.writeHead(400).end();
      return;
    }
    // Responde logo: o Evolution nao espera a IA.
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"ok":true}');
    const evento = String(corpo?.event || '').toLowerCase().replace(/_/g, '.');
    if (evento !== 'messages.upsert') return;
    const dados = Array.isArray(corpo.data) ? corpo.data : [corpo.data];
    for (const d of dados) tratar(d).catch((e) => log('erro ao tratar mensagem:', e?.message || e));
    return;
  }
  if (req.method === 'POST' && caminho === '/iniciar' && CFG.iniciarSegredo) {
    if (String(req.headers['x-segredo'] || '') !== CFG.iniciarSegredo) {
      res.writeHead(401).end();
      return;
    }
    let pedido;
    try {
      pedido = JSON.parse(await lerCorpo(req));
    } catch {
      res.writeHead(400).end();
      return;
    }
    const saida = await iniciarConversa(pedido || {}).catch((e) => ({ ok: false, motivo: e?.message || 'erro' }));
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(saida));
    return;
  }
  res.writeHead(404).end();
});

servidor.listen(CFG.porta, () => {
  log(`agente "${CFG.instancia}" ouvindo na porta ${CFG.porta}`);
  log(CFG.soEstes.length ? `MODO DE TESTE: so respondo a ${CFG.soEstes.join(', ')}` : 'respondendo a todos os contatos');
  if (!CFG.evoChave) log('ATENCAO: EVOLUTION_CHAVE vazia');
  if (!CFG.iaChave) log('ATENCAO: IA_CHAVE vazia');
});

for (const sinal of ['SIGTERM', 'SIGINT']) process.on(sinal, () => servidor.close(() => process.exit(0)));
