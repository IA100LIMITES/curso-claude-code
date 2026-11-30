// Numeros do mes para o relatorio do cliente.
//
// Le o que o agente de WhatsApp e o site guardaram e devolve os numeros em JSON.
// Nao envia nada para lugar nenhum e nao mostra o texto das conversas.
//
// Uso (na VPS, dentro do conteiner do site, que enxerga as duas pastas):
//   docker exec -i site-SLUG node --input-type=module - --site /dados --agente /agente --mes 2026-11 < relatorio.mjs
// So agente, sem site:
//   docker exec -i agente-SLUG node --input-type=module - --agente /dados --mes 2026-11 < relatorio.mjs
//
// --mes AAAA-MM   mes do relatorio (padrao: o mes passado)
// --abre 8 --fecha 18   horario de atendimento em dias uteis (padrao 8 as 18)
// --sabado 12     ate que horas abre no sabado (padrao: fechado; domingo sempre fechado)

import fs from 'node:fs/promises';
import path from 'node:path';

const args = {};
const bruto = process.argv.slice(2).filter((a) => a !== '-');
for (let i = 0; i < bruto.length; i += 2) args[bruto[i].replace(/^--/, '')] = bruto[i + 1];

const FUSO = args.fuso || 'America/Sao_Paulo';
const abre = Number(args.abre ?? 8);
const fecha = Number(args.fecha ?? 18);
const sabado = args.sabado === undefined ? null : Number(args.sabado);

// Data e hora no fuso do negocio, sem depender do relogio do servidor.
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' });
function local(t) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { mes: `${p.year}-${p.month}`, dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, semana: p.weekday };
}

let mes = args.mes;
if (!mes) {
  const hoje = local(Date.now()).mes.split('-').map(Number);
  const d = new Date(Date.UTC(hoje[0], hoje[1] - 2, 15));
  mes = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
if (!/^\d{4}-\d{2}$/.test(mes)) {
  console.error('Mes invalido. Use --mes AAAA-MM, por exemplo --mes 2026-11');
  process.exit(2);
}

const noMes = (t) => Boolean(t) && local(t).mes === mes;
function foraDoHorario(t) {
  const l = local(t);
  if (l.semana === 'Sun') return true;
  if (l.semana === 'Sat') return sabado === null || l.hora < abre || l.hora >= sabado;
  return l.hora < abre || l.hora >= fecha;
}
const digitos = (v) => String(v || '').replace(/\D/g, '');
const canonico = (v) => {
  const n = digitos(v);
  return n.length === 13 && n.startsWith('55') && n[4] === '9' ? n.slice(0, 4) + n.slice(5) : n;
};

// ---------------------------------------------------------------- leitura

const conversas = [];
if (args.agente) {
  const pasta = path.join(args.agente, 'conversas');
  let arquivos = [];
  try {
    arquivos = (await fs.readdir(pasta)).filter((a) => a.endsWith('.json'));
  } catch {
    /* sem agente ou sem conversa ainda */
  }
  for (const a of arquivos) {
    try {
      const c = JSON.parse(await fs.readFile(path.join(pasta, a), 'utf8'));
      if (Array.isArray(c.mensagens) && c.mensagens.length) conversas.push(c);
    } catch {
      /* arquivo incompleto: fica de fora */
    }
  }
}

let contatosSite = [];
if (args.site) {
  try {
    const l = JSON.parse(await fs.readFile(path.join(args.site, 'contatos.json'), 'utf8'));
    if (Array.isArray(l)) contatosSite = l;
  } catch {
    /* sem site ou sem contato ainda */
  }
}

// ---------------------------------------------------------------- contas

const doSite = new Set(contatosSite.map((c) => canonico(c.numero)));
const r = {
  mes,
  pessoas_atendidas: 0, // conversas com alguma mensagem do cliente no mes
  contatos_novos: 0, // primeira vez que a pessoa aparece
  novos_pelo_site: 0,
  novos_pelo_whatsapp: 0,
  formularios_recebidos: contatosSite.filter((c) => noMes(c.quando)).length,
  resolvidas_so_pelo_agente: 0,
  passaram_para_a_equipe: 0,
  respostas_do_agente: 0,
  mensagens_fora_do_horario: 0,
  pessoas_fora_do_horario: 0,
  esperando_resposta_agora: 0,
  dia_mais_movimentado: null,
  hora_mais_movimentada: null,
};
const porDia = {};
const porHora = {};

for (const c of conversas) {
  const msgs = c.mensagens;
  // A linha de contexto do formulario nao e fala da pessoa.
  const falas = msgs.filter((m) => m.papel === 'cliente' && !String(m.texto).startsWith('[Esta pessoa preencheu o formulario'));
  const noPeriodo = falas.filter((m) => noMes(m.quando));
  const agenteNoMes = msgs.filter((m) => m.papel === 'agente' && noMes(m.quando)).length;
  if (!noPeriodo.length && !agenteNoMes) continue;

  r.respostas_do_agente += agenteNoMes;
  if (!noPeriodo.length) continue;
  r.pessoas_atendidas++;

  if (noMes(msgs[0].quando)) {
    r.contatos_novos++;
    if (doSite.has(canonico(c.numero))) r.novos_pelo_site++;
    else r.novos_pelo_whatsapp++;
  }

  const equipe = msgs.some((m) => m.papel === 'humano' && noMes(m.quando));
  if (equipe) r.passaram_para_a_equipe++;
  else if (agenteNoMes) r.resolvidas_so_pelo_agente++;

  const fora = noPeriodo.filter((m) => foraDoHorario(m.quando));
  r.mensagens_fora_do_horario += fora.length;
  if (fora.length) r.pessoas_fora_do_horario++;

  for (const m of noPeriodo) {
    const l = local(m.quando);
    porDia[l.dia] = (porDia[l.dia] || 0) + 1;
    porHora[l.hora] = (porHora[l.hora] || 0) + 1;
  }
  if (msgs[msgs.length - 1].papel === 'cliente') r.esperando_resposta_agora++;
}

// Quem preencheu o formulario e nunca conversou tambem e contato novo do site.
const comConversa = new Set(conversas.map((c) => canonico(c.numero)));
const vistos = new Set();
for (const c of contatosSite) {
  const k = canonico(c.numero);
  if (!noMes(c.quando) || comConversa.has(k) || vistos.has(k)) continue;
  vistos.add(k);
  r.contatos_novos++;
  r.novos_pelo_site++;
  if (!c.atendido) r.esperando_resposta_agora++;
}

const maior = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
if (maior(porDia)) r.dia_mais_movimentado = { dia: maior(porDia)[0], mensagens: maior(porDia)[1] };
if (maior(porHora)) r.hora_mais_movimentada = { hora: `${maior(porHora)[0]}h`, mensagens: maior(porHora)[1] };

r.observacoes = [
  `Horario considerado: dias uteis das ${abre}h as ${fecha}h${sabado === null ? '' : `, sabado ate as ${sabado}h`}.`,
  'O agente guarda as ultimas 60 mensagens de cada conversa: numa conversa muito longa, as contagens de mensagens ficam abaixo do real. As contagens de pessoas nao sao afetadas.',
  'Conversa em que a equipe nao escreveu conta como "resolvida so pelo agente", mesmo que a pessoa tenha desistido no meio.',
];

console.log(JSON.stringify(r, null, 2));
