/**
 * Testes de app/js/dominio/justica.js: o construtor justo da escala do mês.
 *
 * O QUE SE PROVA
 * --------------
 *   - Os saldos (o que cada um recebeu menos a parte justa, numa janela de 12
 *     meses) e o balanço do mês, contados à mão em casos pequenos.
 *   - Os blocos de sexta a domingo, com a emenda dos feriados e o teto.
 *   - A sugestão da escala: as invariantes I1 a I6 em 300 casos sorteados, as
 *     garantias de justiça (F1 a F4 e F1b) e as histórias H1 a H9 do plano. O
 *     H10, do Refazer, é de outro passo.
 *
 * A RÉGUA NÃO É O MÓDULO
 * ----------------------
 * O que se espera está escrito à mão ou sai de outro caminho: quem está
 * disponível sai de ausentesNoDia, o dia encerrado de diaEncerrado e os
 * feriados de feriadosEntre. O ótimo local (I6) se confere refazendo aqui cada
 * movimento e pesando a escala nova com custoDaEscala, que conta do zero.
 *
 * HIPÓTESES
 * ---------
 * F1 é a garantia exata do ótimo local. Os limites de F1b, F3 e F4 e os números
 * das histórias são hipóteses do plano, conferidas com o algoritmo feito como
 * o plano manda.
 *
 * Calendário de referência: 1/12/2026 é terça; em 2027, 1/1 é sexta, 1/2 e 1/3
 * são segunda, 1/4 é quinta, 1/5 é sábado e 1/8 é domingo. Agosto de 2027 não
 * tem feriado embutido.
 *
 * O controle negativo de cada teste (a mutação do código que o faz falhar) vem
 * no comentário dele.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ausentesNoDia } from '../app/js/dominio/ausencias.js';
import { diaDaSemana, diasDoMes, somarDias } from '../app/js/dominio/datas.js';
import { feriadosEntre } from '../app/js/dominio/feriados.js';
import * as justica from '../app/js/dominio/justica.js';
import { diaEncerrado } from '../app/js/dominio/plantao.js';
import { sorteador } from './apoio/sorteio.mjs';

// Os nomes saem do módulo inteiro, e não de um import com nome: uma função que falta falha só no teste que a chama, e
// não no arquivo inteiro.
const {
  BLOCO_MAXIMO, JANELA_EM_MESES, MAXIMO_DE_MOVIMENTOS, PESO_BLOCOS, PESO_SEGUIDOS,
  balancoDoMes, blocosDoMes, custoDaEscala, saldos, sugerirEscala,
} = justica;

// ---------------------------------------------------------------- Documentos

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, tipo = 'ferias', removida = false) => ({ pessoa, inicio, fim, tipo, removida, t: 1, por: 'x' });
const marcado = (nome, ativo) => ({ nome, ativo, t: 1, por: 'x' });

/** Ana, Bruno e Carla, nessa ordem. */
const TRES = Object.freeze({ ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2) });

/** Os registros de `dias` de um mapa dia -> pessoa. */
function registros(mapa) {
  return Object.fromEntries(Object.entries(mapa).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }]));
}

/** Um documento do formato 3 com as partes dadas. */
function documento({ pessoas = TRES, dias = {}, ausencias = {}, feriados = {}, horaPassagem = '08:00' } = {}) {
  return {
    formato: 3,
    leitura: 1,
    pessoas,
    dias: registros(dias),
    ajustes: { horaPassagem, primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias,
    feriados,
  };
}

/** O documento com `dias` aceitos por cima da escala que ele já tem. */
function aceitar(doc, dias) {
  return { ...doc, dias: { ...doc.dias, ...registros(dias) } };
}

/** Um instante dez dias antes do mês, ao meio-dia: nenhum dia do mês está encerrado. */
function antesDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero - 1, 1 - 10, 12, 0);
}

/** O mês `quantos` meses antes de `mes`. */
function mesAntes(mes, quantos) {
  const [ano, numero] = mes.split('-').map(Number);
  const indice = ano * 12 + (numero - 1) - quantos;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

/** `quantos` dias seguidos a partir de `inicio`. */
function diasSeguidos(inicio, quantos) {
  return Array.from({ length: quantos }, (_, indice) => somarDias(inicio, indice));
}

/** Os dias de vários meses, em ordem. */
const diasDeMeses = (meses) => meses.flatMap((mes) => diasDoMes(mes));

/** O rodízio diário: o dia de índice i fica com ids[(i + deslocamento) % n]. */
function rodizio(dias, ids, deslocamento = 0) {
  return Object.fromEntries(dias.map((dia, indice) => [dia, ids[(indice + deslocamento) % ids.length]]));
}

/** Sugere e aceita cada mês, em ordem, com o "agora" antes dele. */
function simular(doc, meses) {
  let atual = doc;
  for (const mes of meses) atual = aceitar(atual, sugerirEscala(atual, mes, antesDoMes(mes)).dias);
  return atual;
}

const contar = (dias, pessoa) => Object.values(dias).filter((p) => p === pessoa).length;

/** A pessoa de todos os dias da lista, ou undefined se eles não têm a mesma. */
function donoDe(dias, lista) {
  return new Set(lista.map((dia) => dias[dia])).size === 1 ? dias[lista[0]] : undefined;
}

// ---------------------------------------------------------------- A régua, fora do módulo

/** Os ids das pessoas no revezamento, por ordem e depois por id, em texto simples. */
function ativas(doc) {
  return Object.keys(doc.pessoas)
    .filter((id) => !doc.pessoas[id].removida)
    .sort((a, b) => doc.pessoas[a].ordem - doc.pessoas[b].ordem || (a < b ? -1 : 1));
}

/** Quem pode ficar com o dia: no revezamento e sem ausência nele (ausentesNoDia). */
function disponiveis(doc, dia) {
  const fora = new Set(ausentesNoDia(doc, dia).map((ausente) => ausente.pessoa));
  return ativas(doc).filter((id) => !fora.has(id));
}

const encerrado = (doc, dia, agora) => diaEncerrado(dia, agora, doc.ajustes.horaPassagem);
const aceitaNoDia = (doc, dia) => (Object.hasOwn(doc.dias, dia) ? doc.dias[dia].p : null);

function feriadosAtivos(doc, inicio, fim) {
  return new Set(feriadosEntre(doc, inicio, fim).filter((feriado) => feriado.ativo).map((feriado) => feriado.dia));
}

/** Por que um fixo não vale ('encerrado', 'fora' ou 'ausente'), ou null quando vale. */
function motivoDoFixo(doc, dia, pessoa, agora) {
  if (encerrado(doc, dia, agora)) return 'encerrado';
  if (pessoa === null) return null;
  if (!ativas(doc).includes(pessoa)) return 'fora';
  return disponiveis(doc, dia).includes(pessoa) ? null : 'ausente';
}

/** O custo [Q, JF, JT] `a` é menor que `b`, comparando em ordem. */
function menor(a, b) {
  for (let indice = 0; indice < 3; indice += 1) if (a[indice] !== b[indice]) return a[indice] < b[indice];
  return false;
}

/**
 * Roda `chamar` com Math.random, Date.now e new Date() sem argumento lançando:
 * o domínio não lê o relógio nem sorteia. Um Date com argumento continua
 * valendo, porque é assim que as datas viram dias.
 */
function semRelogioNemSorteio(chamar) {
  const DataOriginal = globalThis.Date;
  const sortear = Math.random;
  class DataVigiada extends DataOriginal {
    constructor(...argumentos) {
      if (argumentos.length === 0) throw new Error('new Date() sem argumento lê o relógio');
      super(...argumentos);
    }

    static now() {
      throw new Error('Date.now() lê o relógio');
    }
  }
  globalThis.Date = DataVigiada;
  Math.random = () => {
    throw new Error('Math.random() sorteia');
  };
  try {
    return chamar();
  } finally {
    globalThis.Date = DataOriginal;
    Math.random = sortear;
  }
}

/** O mesmo valor com as chaves de cada objeto na ordem inversa. */
function invertido(valor) {
  if (Array.isArray(valor)) return valor.map(invertido);
  if (valor === null || typeof valor !== 'object') return valor;
  return Object.fromEntries(Object.entries(valor).reverse().map(([chave, item]) => [chave, invertido(item)]));
}

// ---------------------------------------------------------------- Constantes

test('justiça: as constantes do plano', () => {
  assert.equal(JANELA_EM_MESES, 12);
  assert.equal(BLOCO_MAXIMO, 5);
  assert.equal(PESO_SEGUIDOS, 2);
  assert.equal(PESO_BLOCOS, 6);
  assert.equal(MAXIMO_DE_MOVIMENTOS, 1000);
});

// ---------------------------------------------------------------- Saldos e balanço

/**
 * A história de novembro de 2026, contada à mão. O Velho soma quatro
 * disponíveis em 04 e 05/11, então L = mmc(1..4) = 12.
 *   01 Ana    só a Ana já entrou na escala         Ana 0
 *   02 Bruno  Ana e Bruno; Finados                 Bruno +6, Ana −6 (no total e nos feriados)
 *   03 Carla  os três                              Carla +8, Ana −4, Bruno −4
 *   04 Velho  os quatro: a ausência dele não conta Velho +9, cada um −3
 *   05 Velho  idem; é o último dia dele            Velho +9, cada um −3
 *   06 Ana    ausente: só Bruno e Carla            Ana +12, Bruno −6, Carla −6
 *   07 ninguém                                     não conta
 *   08 um id que não é de ninguém                  não conta
 *   09 Bruno  com os três ausentes                 não conta
 *   10 Carla  feriado marcado; os três             Carla +8, Ana −4, Bruno −4 (no total e nos feriados)
 * Total: Ana −8, Bruno −14, Carla +4 (o Velho, +18, entra na conta e não no painel).
 * Feriados: Ana −10, Bruno +2, Carla +8.
 */
function historiaDeNovembro(extras = {}) {
  return documento({
    pessoas: { ...TRES, velho: cadastro('Velho', 3, true) },
    dias: {
      '2026-11-01': 'ana', '2026-11-02': 'bruno', '2026-11-03': 'carla', '2026-11-04': 'velho', '2026-11-05': 'velho',
      '2026-11-06': 'ana', '2026-11-07': null, '2026-11-08': 'fantasma', '2026-11-09': 'bruno', '2026-11-10': 'carla',
    },
    ausencias: {
      'ana-06': ausencia('ana', '2026-11-06', '2026-11-06'),
      'velho-04': ausencia('velho', '2026-11-04', '2026-11-05'),
      'todos-a': ausencia('ana', '2026-11-09', '2026-11-09'),
      'todos-b': ausencia('bruno', '2026-11-09', '2026-11-09', 'indisponivel'),
      'todos-c': ausencia('carla', '2026-11-09', '2026-11-09'),
      ...extras,
    },
    feriados: { '2026-11-10': marcado('Ponto facultativo', true) },
  });
}

test('saldos: recebeu menos a parte justa, dividida entre quem estava disponível, em inteiros de 1/L de dia', () => {
  // Controle negativo: dividir a parte entre todos (sem tirar os ausentes) muda o 06/11; contar a ausência de quem saiu
  // muda o 04 e o 05; esquecer a entrada de cada um muda o 01 a 03; esquecer a saída do Velho muda o 06 e o 10; contar o
  // dia sem ninguém, o id de ninguém ou o dia com todos ausentes muda os totais.
  assert.deepEqual(saldos(historiaDeNovembro(), '2027-01'), {
    unidade: 12,
    total: { ana: -8, bruno: -14, carla: 4 },
    feriados: { ana: -10, bruno: 2, carla: 8 },
  });
});

test('balancoDoMes: os dias e feriados de cada um no mês, e o saldo antes e depois, na ordem e no id', () => {
  // Janeiro de 2027 sobre a história de novembro (L = 12), com a Ana ausente em 02/01:
  //   01 Ana    feriado; os três            Ana +8, Bruno −4, Carla −4 (no total e nos feriados)
  //   02 Bruno  Ana ausente: Bruno e Carla  Bruno +6, Carla −6
  //   04 Velho  saiu: conta a parte de cada um, e o dia não é de ninguém do painel   cada um −4
  //   05 um id que não é de ninguém         não conta
  // Controle negativo: contar o dia do id de ninguém, ou não contar o do Velho, muda o depois; dividir o 02 entre os
  // três muda o da Ana e o da Carla.
  const doc = historiaDeNovembro({ 'ana-jan': ausencia('ana', '2027-01-02', '2027-01-02') });
  const dias = { '2027-01-01': 'ana', '2027-01-02': 'bruno', '2027-01-04': 'velho', '2027-01-05': 'fantasma' };
  assert.deepEqual(balancoDoMes(doc, '2027-01', dias), {
    unidade: 12,
    pessoas: [
      { pessoa: 'ana', dias: 1, feriados: 1, antes: { total: -8, feriados: -10 }, depois: { total: -4, feriados: -2 } },
      { pessoa: 'bruno', dias: 1, feriados: 0, antes: { total: -14, feriados: 2 }, depois: { total: -16, feriados: -2 } },
      { pessoa: 'carla', dias: 0, feriados: 0, antes: { total: 4, feriados: 8 }, depois: { total: -10, feriados: 4 } },
    ],
  });
});

test('balancoDoMes: quem saiu do revezamento conta como disponível até o último dia dele, também no mês', () => {
  // Ana e Bruno no revezamento desde dezembro; o Velho saiu, e o último dia dele é 01/01/2027, encerrado e aceito com
  // ele. L = 6. A janela de janeiro, contada à mão:
  //   29/12 Ana    só a Ana já entrou       Ana 0
  //   30/12 Bruno  Ana e Bruno              Bruno +3, Ana −3
  //   31/12 Velho  os três                  Velho +4, Ana −2, Bruno −2
  // O mês: em 01/01 (feriado) a parte se divide entre os três (a ausência dele não conta, como na janela), Ana −2 e
  // Bruno −2, e não −3 cada, no total e nos feriados; em 02/01 ele já saiu, e a parte é de Ana e Bruno (Ana +3,
  // Bruno −3). Depois: −4 e −4 no total, −2 e −2 nos feriados. Com janeiro aceito, o "antes" de fevereiro é esse mesmo
  // "depois".
  // Controle negativo: a parte do mês só entre as pessoas do revezamento dá −5 e −5 (−3 e −3 nos feriados), e o
  // "depois" de janeiro deixa de ser o "antes" de fevereiro.
  const doc = documento({
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), velho: cadastro('Velho', 2, true) },
    dias: { '2026-12-29': 'ana', '2026-12-30': 'bruno', '2026-12-31': 'velho', '2027-01-01': 'velho' },
    ausencias: { v: ausencia('velho', '2027-01-01', '2027-01-01') },
  });
  const janeiro = { '2027-01-01': 'velho', '2027-01-02': 'ana' };
  const balanco = balancoDoMes(doc, '2027-01', janeiro);
  assert.equal(balanco.unidade, 6);
  assert.deepEqual(balanco.pessoas.map((linha) => [linha.pessoa, linha.antes, linha.depois]), [
    ['ana', { total: -5, feriados: 0 }, { total: -4, feriados: -2 }],
    ['bruno', { total: 1, feriados: 0 }, { total: -4, feriados: -2 }],
  ]);
  const fevereiro = saldos(aceitar(doc, janeiro), '2027-02');
  assert.deepEqual(fevereiro, { unidade: 6, total: { ana: -4, bruno: -4 }, feriados: { ana: -2, bruno: -2 } });
});

test('saldos: a janela vai do dia 1 de 12 meses antes até a véspera do mês', () => {
  // Controle negativo: o saldo com toda a história (sem a janela) deixa dezembro de 2025 pesar em janeiro de 2027; uma
  // janela que inclui o mês conta janeiro de 2027 no "antes".
  const ids = ['ana', 'bruno', 'carla'];
  const meses = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08',
    '2026-09', '2026-10', '2026-11', '2026-12'];
  const emRodizio = rodizio(diasDeMeses(meses), ids);
  const base = documento({ dias: emRodizio });
  // Dezembro de 2025 quase todo da Ana: fora da janela de janeiro de 2027, dentro da de dezembro de 2026.
  const pesado = documento({ dias: { ...emRodizio, ...Object.fromEntries(diasDoMes('2025-12').slice(3).map((dia) => [dia, 'ana'])) } });
  assert.deepEqual(saldos(pesado, '2027-01'), saldos(base, '2027-01'), 'dezembro de 2025 fica fora da janela de janeiro de 2027');
  assert.notDeepEqual(saldos(pesado, '2026-12'), saldos(base, '2026-12'), 'e dentro da de dezembro de 2026');
  // As bordas: 01/01/2026 conta para janeiro de 2027, e 31/12/2025 não.
  const troca = (dia) => documento({ dias: { ...emRodizio, [dia]: emRodizio[dia] === 'ana' ? 'bruno' : 'ana' } });
  assert.notDeepEqual(saldos(troca('2026-01-01'), '2027-01'), saldos(base, '2027-01'), 'o primeiro dia da janela conta');
  assert.deepEqual(saldos(troca('2025-12-31'), '2027-01'), saldos(base, '2027-01'), 'a véspera da janela não conta');
  // O próprio mês não entra no "antes".
  const comJaneiro = aceitar(base, Object.fromEntries(diasDoMes('2027-01').map((dia) => [dia, 'carla'])));
  assert.deepEqual(saldos(comJaneiro, '2027-01'), saldos(base, '2027-01'), 'o mês não entra no antes');
});

// ---------------------------------------------------------------- Desempate

test('justiça: o desempate final é a ordem e depois o id, em texto simples, sem localeCompare', () => {
  // 'Zeca' vem antes de 'ana' em texto simples (a maiúscula vem antes), e depois dela no localeCompare. Agosto de 2027
  // tem todo dia fixo sem ninguém, menos 04/08: os dois estão iguais em tudo, e o desempate decide.
  // Controle negativo: desempatar pelo localeCompare, ou pela ordem inversa, dá o 04/08 à ana no primeiro caso.
  const pessoas = (ordemDoZeca) => ({ ana: cadastro('Ana', 0), Zeca: cadastro('Zeca', ordemDoZeca) });
  const agora = antesDoMes('2027-08');
  const soO4 = Object.fromEntries(diasDoMes('2027-08').filter((dia) => dia !== '2027-08-04').map((dia) => [dia, null]));
  const empate = documento({ pessoas: pessoas(0) });
  assert.deepEqual(balancoDoMes(empate, '2027-08', {}).pessoas.map((linha) => linha.pessoa), ['Zeca', 'ana']);
  assert.equal(sugerirEscala(empate, '2027-08', agora, soO4).dias['2027-08-04'], 'Zeca');
  const pelaOrdem = documento({ pessoas: pessoas(1) });
  assert.deepEqual(balancoDoMes(pelaOrdem, '2027-08', {}).pessoas.map((linha) => linha.pessoa), ['ana', 'Zeca']);
  assert.equal(sugerirEscala(pelaOrdem, '2027-08', agora, soO4).dias['2027-08-04'], 'ana');
});

test('justiça: no empate, o dia fica com quem teve o último dia há mais tempo; num bloco, com quem teve o último bloco', () => {
  // Zeca vem antes de ana na ordem, e os dois estão iguais no custo nos dois casos: sem a regra, ganharia o Zeca.
  // Controle negativo: desempatar só pela ordem dá os dois casos ao Zeca; usar o último dia no bloco dá o bloco a ele.
  const pessoas = { ana: cadastro('Ana', 0), Zeca: cadastro('Zeca', 0) };
  const doc = documento({ pessoas });
  const agora = antesDoMes('2027-08');
  const todosSemNinguem = Object.fromEntries(diasDoMes('2027-08').map((dia) => [dia, null]));
  // Avulso: ana em 01/08, Zeca em 02/08; 03/08 sem ninguém e 04/08 livre. O último dia da ana é o mais velho.
  const avulso = { ...todosSemNinguem, '2027-08-01': 'ana', '2027-08-02': 'Zeca' };
  delete avulso['2027-08-04'];
  assert.equal(sugerirEscala(doc, '2027-08', agora, avulso).dias['2027-08-04'], 'ana');
  // Bloco: ana tem o bloco de 30/07 a 01/08 (o 01/08) e os avulsos 10 e 11/08; Zeca tem o bloco de 06 a 08/08. O bloco
  // de 20 a 22/08 fica livre. Pelo último dia, o do Zeca (08/08) é o mais velho; pelo último bloco, o da ana.
  const bloco = {
    ...todosSemNinguem,
    '2027-08-01': 'ana', '2027-08-06': 'Zeca', '2027-08-07': 'Zeca', '2027-08-08': 'Zeca', '2027-08-10': 'ana', '2027-08-11': 'ana',
  };
  for (const dia of ['2027-08-20', '2027-08-21', '2027-08-22']) delete bloco[dia];
  const sugestao = sugerirEscala(doc, '2027-08', agora, bloco);
  assert.equal(donoDe(sugestao.dias, ['2027-08-20', '2027-08-21', '2027-08-22']), 'ana');
});

// ---------------------------------------------------------------- O custo

test('custoDaEscala: Q conta a âncora contrariada, JF os feriados, e JT pesa dias e blocos seguidos', () => {
  // Agosto de 2027 com Ana e Bruno, sem história: cada dia dá +1 a quem o tem e −1 ao outro (L = 2).
  // Controle negativo: tirar a penalidade de dias seguidos, ou a de blocos seguidos, zera a diferença; tirar JF zera o
  // custo de feriados; tirar a âncora zera o Q.
  const pessoas = { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1) };
  const doc = documento({ pessoas, feriados: { '2027-08-04': marcado('Ponto facultativo', true) } });
  const agora = antesDoMes('2027-08');
  const L = saldos(doc, '2027-08').unidade;
  assert.equal(L, 2);
  // Dias seguidos: os mesmos dias para cada um, emendados em S1 e alternados em S2.
  const s1 = { '2027-08-02': 'ana', '2027-08-03': 'ana', '2027-08-10': 'bruno', '2027-08-11': 'bruno' };
  const s2 = { '2027-08-02': 'ana', '2027-08-03': 'bruno', '2027-08-10': 'ana', '2027-08-11': 'bruno' };
  const [q1, jf1, jt1] = custoDaEscala(doc, '2027-08', agora, s1, {});
  const [q2, jf2, jt2] = custoDaEscala(doc, '2027-08', agora, s2, {});
  assert.deepEqual([q1, jf1, q2, jf2], [0, 0, 0, 0]);
  assert.equal(jt1 - jt2, 2 * PESO_SEGUIDOS * L * L, 'dois pares de dias seguidos');
  // Blocos seguidos: três fins de semana para cada um, emendados em S3 e alternados em S4.
  const fins = (donos) => Object.fromEntries(['2027-08-06', '2027-08-13', '2027-08-20', '2027-08-27']
    .flatMap((sexta, indice) => diasSeguidos(sexta, 3).map((dia) => [dia, donos[indice]])));
  const [, , jt3] = custoDaEscala(doc, '2027-08', agora, fins(['ana', 'ana', 'bruno', 'bruno']), {});
  const [, , jt4] = custoDaEscala(doc, '2027-08', agora, fins(['ana', 'bruno', 'ana', 'bruno']), {});
  assert.equal(jt3 - jt4, 2 * PESO_BLOCOS * L * L, 'dois pares de blocos seguidos');
  // Feriado: 04/08 da Ana dá +1 a ela e −1 ao Bruno no saldo de feriados.
  assert.equal(custoDaEscala(doc, '2027-08', agora, { '2027-08-04': 'ana' }, {})[1], 2);
  // Âncora: com o sábado 07/08 fixo para a Ana, a sexta e o domingo são unidades com âncora nela.
  const fixos = { '2027-08-07': 'ana' };
  assert.equal(custoDaEscala(doc, '2027-08', agora, { '2027-08-06': 'bruno', '2027-08-07': 'ana', '2027-08-08': 'ana' }, fixos)[0], 1);
  assert.equal(custoDaEscala(doc, '2027-08', agora, { '2027-08-06': 'ana', '2027-08-07': 'ana', '2027-08-08': 'ana' }, fixos)[0], 0);
});

test('custoDaEscala: dentro do mesmo bloco os dias não contam como seguidos', () => {
  // A Ana sozinha com março de 2027 inteiro: o saldo fica em dia (L = 1) e JT é só a penalidade. Conta feita à mão:
  // março tem 30 pares de dias, 8 deles dentro dos 4 blocos (5–7, 12–14, 19–21 e 26–28, a Paixão de Cristo na sexta
  // 26); ficam 22 pares seguidos × 2 e 3 pares de blocos seguidos × 6, e JT = 62.
  // Controle negativo: contar também os pares de dentro do bloco dá 78.
  const doc = documento({ pessoas: { ana: cadastro('Ana', 0) } });
  const marco = Object.fromEntries(diasDoMes('2027-03').map((dia) => [dia, 'ana']));
  assert.deepEqual(custoDaEscala(doc, '2027-03', antesDoMes('2027-03'), marco, {}), [0, 0, 62]);
});

test('sugerirEscala: começa o guloso por mais de uma ordem e fica com a de menor custo', () => {
  // Janeiro de 2027 aceito em rodízio, mas com todas as sextas, sábados e domingos do Bruno. Em fevereiro, a ordem
  // do plano sozinha (feriado, bloco, avulso) para num ótimo local com JT = 72; começando também pela ordem sem
  // classe, a sugestão chega a JT = 0, o piso (JT é soma de quadrados e de penalidades): todos em dia e sem dia
  // nem bloco seguido.
  // Controle negativo: só o começo do plano dá JT = 72.
  const ids = ['ana', 'bruno', 'carla'];
  const janeiro = Object.fromEntries(diasDoMes('2027-01').map((dia, indice) => {
    const semana = diaDaSemana(dia);
    return [dia, semana === 0 || semana === 5 || semana === 6 ? 'bruno' : ids[indice % 3]];
  }));
  const doc = documento({ dias: janeiro });
  const agora = new Date(2027, 0, 20, 12, 0);
  const { dias } = sugerirEscala(doc, '2027-02', agora);
  const [q, , jt] = custoDaEscala(doc, '2027-02', agora, dias, {});
  assert.deepEqual([q, jt], [0, 0]);
});

// ---------------------------------------------------------------- Blocos

test('H8: a emenda de quinta e segunda, o teto de 5 dias e os blocos que nunca dividem um dia', () => {
  // Agosto de 2027 com feriados marcados:
  //   segunda 02 a quinta 05: todos feriados -> sexta 30/07 a terça 03/08, e quarta 04 a domingo 08;
  //   quinta 12 e segunda 16 -> quinta 12 a segunda 16;
  //   quinta 19, segunda 23 e terça 24 -> quinta 19 a segunda 23, e a terça avulsa.
  // Controle negativo: sem a emenda, todo bloco é de sexta a domingo; sem o teto, o de 19 vai até a terça 24 e o
  // primeiro come a quarta 04; crescer para trás no empate dá outro bloco em 12 a 16 só se a regra mudar a ordem.
  const feriados = Object.fromEntries([
    '2027-08-02', '2027-08-03', '2027-08-04', '2027-08-05', '2027-08-12', '2027-08-16', '2027-08-19', '2027-08-23', '2027-08-24',
  ].map((dia) => [dia, marcado('Ponto facultativo', true)]));
  const doc = documento({ feriados });
  const bloco = (inicio, quantos) => {
    const dias = diasSeguidos(inicio, quantos);
    return { dias, noMes: dias.filter((dia) => dia.startsWith('2027-08')), vizinhos: dias.filter((dia) => !dia.startsWith('2027-08')) };
  };
  assert.deepEqual(blocosDoMes(doc, '2027-08'), [
    bloco('2027-07-30', 5), bloco('2027-08-04', 5), bloco('2027-08-12', 5), bloco('2027-08-19', 5), bloco('2027-08-27', 3),
  ]);
});

test('H8: os blocos de 2027 com os feriados embutidos', () => {
  // Controle negativo: sem a emenda, Carnaval, Corpus Christi, São João, 20/9 e 15/11 viram sexta a domingo.
  const doc = documento();
  const comeca = (mes, inicio, quantos) => {
    const achado = blocosDoMes(doc, mes).find((bloco) => bloco.dias[0] === inicio);
    assert.ok(achado, `${mes}: um bloco começa em ${inicio}`);
    assert.deepEqual(achado.dias, diasSeguidos(inicio, quantos), `${mes}: o bloco de ${inicio}`);
    return achado;
  };
  comeca('2027-02', '2027-02-05', 5); // Carnaval: sexta 5 a terça 9.
  comeca('2027-05', '2027-05-27', 4); // Corpus Christi: quinta 27 a domingo 30.
  comeca('2027-06', '2027-06-24', 4); // São João: quinta 24 a domingo 27.
  comeca('2027-09', '2027-09-17', 4); // 20/9, segunda: sexta 17 a segunda 20.
  comeca('2027-11', '2027-11-12', 4); // 15/11, segunda: sexta 12 a segunda 15.
  // 1/5 no sábado: o bloco de sexta 30/4 a domingo 2/5 atravessa o mês, visto dos dois lados.
  const deMaio = comeca('2027-05', '2027-04-30', 3);
  assert.deepEqual([deMaio.noMes, deMaio.vizinhos], [['2027-05-01', '2027-05-02'], ['2027-04-30']]);
  const deAbril = comeca('2027-04', '2027-04-30', 3);
  assert.deepEqual([deAbril.noMes, deAbril.vizinhos], [['2027-04-30'], ['2027-05-01', '2027-05-02']]);
});

test('blocos: com feriados sorteados, todo bloco tem sexta a domingo, cresce só por feriado, até o teto, e não divide dia', () => {
  // Controle negativo: sem o teto, dois blocos chegam a dividir um dia e passam de 5; com o bloco crescendo sem
  // feriado, ou parando antes do teto com feriado ao lado, as regras de crescimento reprovam.
  const sorte = sorteador(20270501);
  for (let caso = 0; caso < 200; caso += 1) {
    const feriados = {};
    for (let marcados = sorte.inteiro(14); marcados > 0; marcados -= 1) {
      feriados[somarDias('2027-01-01', sorte.inteiro(365))] = marcado('Ponto facultativo', true);
    }
    const doc = documento({ feriados });
    const mes = `2027-${String(1 + sorte.inteiro(12)).padStart(2, '0')}`;
    const doMes = diasDoMes(mes);
    const ativos = feriadosAtivos(doc, somarDias(doMes[0], -15), somarDias(doMes.at(-1), 15));
    const blocos = blocosDoMes(doc, mes);
    const vistos = new Set();
    for (const { dias, noMes, vizinhos } of blocos) {
      const contexto = `caso ${caso}, ${mes}, bloco ${dias[0]}`;
      assert.deepEqual(dias, diasSeguidos(dias[0], dias.length), `${contexto}: dias seguidos`);
      assert.ok(dias.length <= BLOCO_MAXIMO, `${contexto}: até o teto`);
      const sexta = dias.find((dia) => diaDaSemana(dia) === 5);
      assert.ok(sexta && dias.includes(somarDias(sexta, 1)) && dias.includes(somarDias(sexta, 2)), `${contexto}: sexta a domingo`);
      for (const dia of dias) {
        const doNucleo = dia >= sexta && dia <= somarDias(sexta, 2);
        assert.ok(doNucleo || ativos.has(dia), `${contexto}: ${dia} só entra por ser feriado`);
        assert.ok(!vistos.has(dia), `${contexto}: ${dia} em dois blocos`);
        vistos.add(dia);
      }
      if (dias.length < BLOCO_MAXIMO) {
        assert.ok(!ativos.has(somarDias(dias[0], -1)) && !ativos.has(somarDias(dias.at(-1), 1)), `${contexto}: parou com feriado ao lado`);
      }
      assert.deepEqual(noMes, dias.filter((dia) => dia.startsWith(mes)), `${contexto}: noMes`);
      assert.deepEqual(vizinhos, dias.filter((dia) => !dia.startsWith(mes)), `${contexto}: vizinhos`);
      assert.ok(noMes.length > 0, `${contexto}: o bloco toca o mês`);
    }
    // Todo fim de semana do mês está num bloco, e os blocos vêm em ordem.
    for (const dia of doMes) if ([0, 5, 6].includes(diaDaSemana(dia))) assert.ok(vistos.has(dia), `caso ${caso}: ${dia} sem bloco`);
    assert.deepEqual(blocos.map((bloco) => bloco.dias[0]), blocos.map((bloco) => bloco.dias[0]).sort(), `caso ${caso}: em ordem`);
  }
});

// ---------------------------------------------------------------- A sugestão: casos escritos à mão

test('sugerirEscala: o mês inteiro, com o dia encerrado tal como está na escala aceita, até de quem saiu ou de ninguém', () => {
  // Controle negativo: sobrescrever o dia encerrado com a sugestão muda 01 a 03/12.
  const doc = documento({
    pessoas: { ...TRES, velho: cadastro('Velho', 3, true) },
    dias: { '2026-12-01': 'velho', '2026-12-02': 'fantasma', '2026-12-03': null },
  });
  const agora = new Date(2026, 11, 4, 12, 0);
  const { dias } = sugerirEscala(doc, '2026-12', agora);
  assert.deepEqual(Object.keys(dias), diasDoMes('2026-12'));
  assert.deepEqual([dias['2026-12-01'], dias['2026-12-02'], dias['2026-12-03']], ['velho', 'fantasma', null]);
  assert.ok(diasDoMes('2026-12').slice(3).every((dia) => ['ana', 'bruno', 'carla'].includes(dias[dia])));
});

test('sugerirEscala: um fixo de outro mês não conta nem gera aviso', () => {
  const doc = simular(documento(), ['2026-12']);
  const agora = antesDoMes('2027-01');
  const sem = sugerirEscala(doc, '2027-01', agora);
  assert.deepEqual(sugerirEscala(doc, '2027-01', agora, { '2027-02-01': 'ana', '2026-12-31': 'bruno' }), sem);
});

// ---------------------------------------------------------------- A sugestão: 300 casos sorteados

const SEMENTE = 20270201;
const CASOS = 300;
/** Ids que se ordenam diferente em texto simples e no localeCompare (maiúscula, hífen, sublinhado). */
const IDS = ['ana', 'Bruno', 'carla', 'davi-2', 'eva_3', 'Zeca'];
const HORAS = ['08:00', '08:00', '08:00', '00:00', '07:30', '23:30'];
const FERIADOS_DE_2027 = [
  '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-26', '2027-04-21', '2027-05-01', '2027-05-05', '2027-05-27',
  '2027-06-24', '2027-09-07', '2027-09-20', '2027-10-12', '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25',
];

function embaralhar(sorte, lista) {
  const copia = [...lista];
  for (let indice = copia.length - 1; indice > 0; indice -= 1) {
    const outro = sorte.inteiro(indice + 1);
    [copia[indice], copia[outro]] = [copia[outro], copia[indice]];
  }
  return copia;
}

/** Um mês ao acaso: em geral alguém de `quem`, às vezes ninguém, às vezes um id que não é de ninguém. */
function aoAcaso(sorte, mes, quem) {
  return Object.fromEntries(diasDoMes(mes).map((dia) => {
    const sorteio = sorte.inteiro(20);
    return [dia, sorteio < 2 ? null : sorteio === 2 ? 'fantasma' : sorte.escolher(quem)];
  }));
}

/**
 * Um caso: 2 a 4 pessoas, às vezes uma que saiu com dias passados; 0 a 6 meses
 * de história, ao acaso ou pela própria sugestão aceita mês a mês; ausências
 * (algumas canceladas, algumas de quem saiu); feriados desligados e marcados;
 * a escala aceita do mês, às vezes; 0 a 5 fixos, alguns inválidos; e o "agora"
 * antes do mês ou dentro dele.
 */
function sortearCaso(sorte) {
  const ids = embaralhar(sorte, IDS).slice(0, 2 + sorte.inteiro(3));
  const pessoas = Object.fromEntries(ids.map((id) => [id, cadastro(id, sorte.inteiro(3))]));
  const comVelho = sorte.inteiro(3) === 0;
  if (comVelho) pessoas.velho = cadastro('Velho', 1, true);
  const quem = comVelho ? [...ids, 'velho'] : ids;
  const mes = `2027-${String(1 + sorte.inteiro(12)).padStart(2, '0')}`;
  const doMes = diasDoMes(mes);
  const ausencias = {};
  for (let quantas = sorte.inteiro(5); quantas > 0; quantas -= 1) {
    const pessoa = comVelho && sorte.inteiro(6) === 0 ? 'velho' : sorte.escolher(ids);
    const inicio = somarDias(doMes[0], sorte.inteiro(75) - 40);
    const tipo = sorte.escolher(['ferias', 'indisponivel']);
    ausencias[`aus-${quantas}`] = ausencia(pessoa, inicio, somarDias(inicio, sorte.inteiro(21)), tipo, sorte.inteiro(8) === 0);
  }
  // Às vezes, um fim de semana que ninguém cobre inteiro: a primeira pessoa falta na sexta, a segunda no domingo e as
  // outras nos três dias. Sem isso, o sorteio quase nunca chega a um bloco dividido.
  if (sorte.inteiro(5) === 0) {
    const sexta = sorte.escolher(doMes.filter((dia) => diaDaSemana(dia) === 5 && doMes.includes(somarDias(dia, 2))));
    ids.forEach((id, posicao) => {
      const inicio = posicao === 1 ? somarDias(sexta, 2) : sexta;
      ausencias[`fim-${id}`] = ausencia(id, inicio, posicao === 0 ? sexta : somarDias(sexta, 2), 'indisponivel');
    });
  }
  const feriados = {};
  if (sorte.inteiro(3) === 0) feriados[sorte.escolher(FERIADOS_DE_2027)] = marcado('Desligado', false);
  if (sorte.inteiro(3) === 0) {
    const dia = sorte.escolher(doMes);
    if (!FERIADOS_DE_2027.includes(dia)) feriados[dia] = marcado('Ponto facultativo', sorte.inteiro(4) !== 0);
  }
  let doc = documento({ pessoas, ausencias, feriados, horaPassagem: sorte.escolher(HORAS) });
  const meses = Math.max(sorte.inteiro(7), comVelho ? 1 : 0);
  const pelaSugestao = sorte.inteiro(2) === 0;
  for (let atras = meses; atras >= 1; atras -= 1) {
    const anterior = mesAntes(mes, atras);
    // O Velho só tem dias nos meses ao acaso: a sugestão nunca o escala.
    const acaso = !pelaSugestao || (comVelho && atras === meses);
    doc = aceitar(doc, acaso ? aoAcaso(sorte, anterior, quem) : sugerirEscala(doc, anterior, antesDoMes(anterior)).dias);
  }
  if (sorte.inteiro(3) !== 0) doc = aceitar(doc, aoAcaso(sorte, mes, quem));
  const [ano, numero] = mes.split('-').map(Number);
  const agora = sorte.inteiro(2) === 0
    ? new Date(ano, numero - 1, -sorte.inteiro(20), sorte.inteiro(24), 0)
    : new Date(ano, numero - 1, 1 + sorte.inteiro(doMes.length), sorte.inteiro(24), sorte.escolher([0, 30]));
  const fixos = {};
  for (let quantos = sorte.inteiro(6); quantos > 0; quantos -= 1) {
    const qual = sorte.inteiro(10);
    let pessoa = sorte.escolher(ids);
    if (qual === 0) pessoa = null;
    else if (qual === 1) pessoa = comVelho ? 'velho' : 'fantasma';
    else if (qual === 2) pessoa = 'fantasma';
    fixos[sorte.escolher(doMes)] = pessoa;
  }
  return { documento: doc, mes, agora, fixos };
}

let sorteados;
/** Os 300 casos, com a sugestão de cada um, sorteados uma vez para todos os testes. */
function casos() {
  if (!sorteados) {
    const sorte = sorteador(SEMENTE);
    const lista = [];
    for (let indice = 0; indice < CASOS; indice += 1) {
      const caso = sortearCaso(sorte);
      caso.indice = indice;
      caso.resultado = sugerirEscala(caso.documento, caso.mes, caso.agora, caso.fixos);
      lista.push(caso);
    }
    sorteados = lista;
  }
  return sorteados;
}

/** O dia não está encerrado e não tem fixo que vale: a sugestão escolhe quem fica com ele. */
function livre(caso, dia) {
  const { documento: doc, agora, fixos } = caso;
  if (encerrado(doc, dia, agora)) return false;
  return !(Object.hasOwn(fixos, dia) && motivoDoFixo(doc, dia, fixos[dia], agora) === null);
}

test('sorteio: os casos exercitam o que as invariantes conferem', () => {
  // Confere o arnês: um sorteio que não chega a um caso não diz nada sobre ele.
  const vistos = new Set();
  let comEncerrado = 0;
  let comVelhoNaHistoria = 0;
  let fixosQueValem = 0;
  for (const caso of casos()) {
    for (const aviso of caso.resultado.avisos) vistos.add(aviso.tipo === 'fixo-descartado' ? `fixo-${aviso.motivo}` : aviso.tipo);
    if (diasDoMes(caso.mes).some((dia) => encerrado(caso.documento, dia, caso.agora))) comEncerrado += 1;
    if (Object.values(caso.documento.dias).some((registro) => registro.p === 'velho')) comVelhoNaHistoria += 1;
    fixosQueValem += Object.keys(caso.fixos).filter((dia) => motivoDoFixo(caso.documento, dia, caso.fixos[dia], caso.agora) === null).length;
  }
  assert.deepEqual([...vistos].sort(), ['bloco-dividido', 'fixo-ausente', 'fixo-encerrado', 'fixo-fora', 'todos-ausentes']);
  assert.ok(comEncerrado >= 60, `casos com dia encerrado: ${comEncerrado}`);
  assert.ok(comVelhoNaHistoria >= 30, `casos com quem saiu na história: ${comVelhoNaHistoria}`);
  assert.ok(fixosQueValem >= 100, `fixos que valem: ${fixosQueValem}`);
});

test('I1: nenhum ausente nem ninguém fora do revezamento num dia não encerrado', () => {
  // Controle negativo: aceitar o fixo de quem está ausente, ou tirar o filtro de ausentes das candidatas.
  for (const { documento: doc, mes, agora, resultado, indice } of casos()) {
    assert.deepEqual(Object.keys(resultado.dias).sort(), diasDoMes(mes), `caso ${indice}: o mês inteiro, e só ele`);
    for (const dia of diasDoMes(mes)) {
      const pessoa = resultado.dias[dia];
      if (pessoa === null || encerrado(doc, dia, agora)) continue;
      assert.ok(disponiveis(doc, dia).includes(pessoa), `caso ${indice}, ${dia}: ${pessoa} está ausente ou fora`);
    }
  }
});

test('I2: os fixos que valem e os dias encerrados ficam como estão; o fixo que não vale sai com aviso', () => {
  // Controle negativo: sobrescrever o dia encerrado; aceitar o fixo de quem está ausente sem aviso.
  for (const { documento: doc, mes, agora, fixos, resultado, indice } of casos()) {
    const esperados = [];
    for (const dia of diasDoMes(mes)) {
      if (encerrado(doc, dia, agora)) assert.equal(resultado.dias[dia], aceitaNoDia(doc, dia), `caso ${indice}, ${dia} encerrado`);
      if (!Object.hasOwn(fixos, dia)) continue;
      const motivo = motivoDoFixo(doc, dia, fixos[dia], agora);
      if (motivo === null) assert.equal(resultado.dias[dia], fixos[dia], `caso ${indice}, ${dia} fixo`);
      else esperados.push({ tipo: 'fixo-descartado', dia, pessoa: fixos[dia], motivo });
    }
    assert.deepEqual(resultado.avisos.filter((aviso) => aviso.tipo === 'fixo-descartado'), esperados, `caso ${indice}`);
  }
});

test('I3: o bloco fica com uma pessoa só quando dá, e com a âncora quando ela pode ficar com o trecho todo', () => {
  // Controle negativo: tirar Q do custo (a coesão do bloco) deixa trechos com outra pessoa que não a âncora.
  let inteiros = 0;
  let comAncora = 0;
  for (const caso of casos()) {
    const { documento: doc, mes, resultado, indice } = caso;
    const pessoaDe = (dia) => (dia.startsWith(mes) ? resultado.dias[dia] : aceitaNoDia(doc, dia));
    const comuns = (lista) => lista.map((dia) => disponiveis(doc, dia)).reduce((a, b) => a.filter((id) => b.includes(id)));
    for (const bloco of blocosDoMes(doc, mes)) {
      if (bloco.noMes.every((dia) => livre(caso, dia)) && comuns(bloco.noMes).length > 0) {
        inteiros += 1;
        assert.equal(new Set(bloco.noMes.map(pessoaDe)).size, 1, `caso ${indice}: o bloco de ${bloco.dias[0]} dividido`);
      }
      // Os trechos de dias livres do bloco, e as pessoas dos dias do bloco logo antes e logo depois de cada um.
      for (let inicio = 0; inicio < bloco.dias.length; inicio += 1) {
        if (!bloco.dias[inicio].startsWith(mes) || !livre(caso, bloco.dias[inicio])) continue;
        if (inicio > 0 && bloco.dias[inicio - 1].startsWith(mes) && livre(caso, bloco.dias[inicio - 1])) continue;
        let fim = inicio;
        while (fim + 1 < bloco.dias.length && bloco.dias[fim + 1].startsWith(mes) && livre(caso, bloco.dias[fim + 1])) fim += 1;
        const trecho = bloco.dias.slice(inicio, fim + 1);
        const ancoras = [bloco.dias[inicio - 1], bloco.dias[fim + 1]].filter(Boolean).map(pessoaDe).filter((p) => p !== null);
        const podem = comuns(trecho);
        const ancorasQuePodem = ancoras.filter((ancora) => podem.includes(ancora));
        if (ancorasQuePodem.length === 0) continue;
        comAncora += 1;
        const dono = donoDe(resultado.dias, trecho);
        assert.ok(ancorasQuePodem.includes(dono), `caso ${indice}: o trecho de ${trecho[0]} ficou com ${dono}, e não com ${ancorasQuePodem}`);
      }
    }
  }
  assert.ok(inteiros >= 300 && comAncora >= 30, `blocos inteiros: ${inteiros}; trechos com âncora: ${comAncora}`);
});

test('I4: só fica sem ninguém o dia de fixo "Ninguém", o encerrado sem ninguém ou o dia com todos ausentes', () => {
  // Controle negativo: deixar sem ninguém um dia em que alguém pode; não avisar o dia com todos ausentes.
  for (const caso of casos()) {
    const { documento: doc, mes, agora, fixos, resultado, indice } = caso;
    const esperados = [];
    for (const dia of diasDoMes(mes)) {
      const vazio = disponiveis(doc, dia).length === 0;
      if (livre(caso, dia) && vazio) esperados.push({ tipo: 'todos-ausentes', dia });
      if (resultado.dias[dia] !== null) continue;
      const explicado = (encerrado(doc, dia, agora) && aceitaNoDia(doc, dia) === null)
        || (!encerrado(doc, dia, agora) && Object.hasOwn(fixos, dia) && fixos[dia] === null)
        || (livre(caso, dia) && vazio);
      assert.ok(explicado, `caso ${indice}, ${dia}: sem ninguém sem motivo`);
    }
    assert.deepEqual(resultado.avisos.filter((aviso) => aviso.tipo === 'todos-ausentes'), esperados, `caso ${indice}`);
  }
});

test('I5: o arnês do relógio lança no que lê o relógio ou sorteia, e deixa o resto', () => {
  // Confere o instrumento antes de confiar nele.
  semRelogioNemSorteio(() => {
    assert.throws(() => new Date(), /relógio/);
    assert.throws(() => Date.now(), /relógio/);
    assert.throws(() => Math.random(), /sorteia/);
    assert.equal(new Date(2027, 0, 1).getFullYear(), 2027);
    assert.equal(Date.UTC(2027, 0, 1), 1798761600000);
  });
  assert.equal(typeof Date.now(), 'number');
  assert.equal(typeof Math.random(), 'number');
});

test('I5: a mesma entrada dá a mesma sugestão, sem relógio e sem sorteio, qualquer que seja a ordem das chaves', () => {
  // Controle negativo: um Math.random no desempate, ou uma ordem tirada de Object.keys sem ordenar.
  for (const { documento: doc, mes, agora, fixos, resultado, indice } of casos()) {
    assert.deepEqual(semRelogioNemSorteio(() => sugerirEscala(doc, mes, agora, fixos)), resultado, `caso ${indice}: de novo`);
    assert.deepEqual(sugerirEscala(invertido(doc), mes, agora, invertido(fixos)), resultado, `caso ${indice}: chaves invertidas`);
  }
  const { documento: doc, mes, agora, fixos, resultado } = casos()[0];
  semRelogioNemSorteio(() => {
    saldos(doc, mes);
    balancoDoMes(doc, mes, resultado.dias);
    blocosDoMes(doc, mes);
    custoDaEscala(doc, mes, agora, resultado.dias, fixos);
  });
});

test('I6: as unidades cobrem os dias livres com alguém disponível, uma pessoa por unidade, entre as candidatas', () => {
  for (const caso of casos()) {
    const { documento: doc, mes, resultado: { dias, unidades }, indice } = caso;
    const cobertos = [];
    for (const unidade of unidades) {
      const contexto = `caso ${indice}, unidade de ${unidade.dias[0]}`;
      assert.deepEqual(unidade.dias, diasSeguidos(unidade.dias[0], unidade.dias.length), `${contexto}: dias seguidos`);
      if (!unidade.bloco) assert.equal(unidade.dias.length, 1, `${contexto}: o avulso tem um dia`);
      const podem = unidade.dias.map((dia) => disponiveis(doc, dia)).reduce((a, b) => a.filter((id) => b.includes(id)));
      assert.deepEqual(unidade.candidatos, podem, `${contexto}: as candidatas, na ordem`);
      assert.ok(unidade.candidatos.includes(unidade.pessoa), `${contexto}: a pessoa é candidata`);
      assert.ok(unidade.dias.every((dia) => dias[dia] === unidade.pessoa), `${contexto}: a pessoa em todos os dias`);
      cobertos.push(...unidade.dias);
    }
    const esperados = diasDoMes(mes).filter((dia) => livre(caso, dia) && disponiveis(doc, dia).length > 0);
    assert.deepEqual(cobertos, esperados, `caso ${indice}: os dias das unidades, em ordem e sem repetir`);
  }
});

/** Os movimentos da melhoria local: mover uma unidade para outra candidata, ou trocar as pessoas de duas. */
function movimentos(unidades) {
  const lista = [];
  unidades.forEach((unidade, indice) => {
    for (const outra of unidade.candidatos) if (outra !== unidade.pessoa) lista.push([[indice, outra]]);
  });
  for (let a = 0; a < unidades.length; a += 1) {
    for (let b = a + 1; b < unidades.length; b += 1) {
      const [u, v] = [unidades[a], unidades[b]];
      if (u.pessoa !== v.pessoa && u.candidatos.includes(v.pessoa) && v.candidatos.includes(u.pessoa)) {
        lista.push([[a, v.pessoa], [b, u.pessoa]]);
      }
    }
  }
  return lista;
}

function aplicar(dias, unidades, movimento) {
  const novo = { ...dias };
  for (const [indice, pessoa] of movimento) for (const dia of unidades[indice].dias) novo[dia] = pessoa;
  return novo;
}

test('I6: nenhum movimento (mover uma unidade ou trocar duas) baixa o custo da sugestão', () => {
  // Cada movimento custa uma chamada de custoDaEscala, que refaz o saldo da janela (uns 0,4 ms): os 300 casos dariam
  // 12 mil chamadas e 4 s (medido em 2026-12-03), então o I6 pesa todos os movimentos de um em cada dois casos.
  // Controle negativo: desligar a melhoria local (só o guloso) deixa movimentos que baixam o custo.
  let pesados = 0;
  for (const { documento: doc, mes, agora, fixos, resultado: { dias, unidades }, indice } of casos()) {
    if (indice % 2 !== 0) continue;
    const base = custoDaEscala(doc, mes, agora, dias, fixos);
    assert.ok(base.every(Number.isSafeInteger), `caso ${indice}: o custo é de inteiros`);
    for (const movimento of movimentos(unidades)) {
      const custo = custoDaEscala(doc, mes, agora, aplicar(dias, unidades, movimento), fixos);
      pesados += 1;
      assert.ok(!menor(custo, base), `caso ${indice}: ${JSON.stringify(movimento)} baixa [${base}] para [${custo}]`);
    }
  }
  assert.ok(pesados >= 4000, `movimentos pesados: ${pesados}`);
});

// ---------------------------------------------------------------- Justiça

test('F1: no ótimo local, o avulso sem feriado fica a até 3 dias de quem podia pegá-lo; com feriado, a até 1 feriado', () => {
  // A garantia exata: mover o avulso para q não baixa o custo, e isso limita a diferença a 1 + PESO_SEGUIDOS dias, ou a
  // 1 feriado quando o dia é feriado (JF vem antes de JT). Controle negativo: só o guloso; J sem JF.
  let semFeriado = 0;
  let comFeriado = 0;
  for (const { documento: doc, mes, resultado: { dias, unidades }, indice } of casos()) {
    const balanco = balancoDoMes(doc, mes, dias);
    const L = balanco.unidade;
    const depois = Object.fromEntries(balanco.pessoas.map((linha) => [linha.pessoa, linha.depois]));
    const doMes = diasDoMes(mes);
    const feriados = feriadosAtivos(doc, doMes[0], doMes.at(-1));
    for (const { dias: [dia], pessoa, candidatos, bloco } of unidades) {
      if (bloco) continue;
      for (const outra of candidatos) {
        if (outra === pessoa) continue;
        if (feriados.has(dia)) {
          comFeriado += 1;
          const diferenca = depois[pessoa].feriados - depois[outra].feriados;
          assert.ok(diferenca <= L, `caso ${indice}, ${dia}: ${pessoa} fica ${diferenca / L} feriado à frente de ${outra}`);
        } else {
          semFeriado += 1;
          const diferenca = depois[pessoa].total - depois[outra].total;
          assert.ok(diferenca <= 3 * L, `caso ${indice}, ${dia}: ${pessoa} fica ${diferenca / L} dias à frente de ${outra}`);
        }
      }
    }
  }
  assert.ok(semFeriado >= 1000 && comFeriado >= 10, `avulsos conferidos: ${semFeriado} sem feriado, ${comFeriado} com`);
});

test('F2: a ausência é neutra: quem não trabalhou sobe só a parte dele; quem trabalhou ausente ganha o dia inteiro', () => {
  // Novembro e dezembro de 2026 em rodízio a partir da Ana: 01/12 é da Ana, 02/12 do Bruno, 03/12 da Carla. L = 6, e
  // a parte de cada um num dia dos três é 2. Controle negativo: dividir a parte entre todos, sem tirar os ausentes.
  const historia = rodizio(diasDeMeses(['2026-11', '2026-12']), ['ana', 'bruno', 'carla']);
  assert.deepEqual([historia['2026-12-01'], historia['2026-12-02'], historia['2026-12-03']], ['ana', 'bruno', 'carla']);
  const com = (ausencias) => documento({ dias: historia, ausencias });
  const antes = saldos(com({}), '2027-01');
  assert.equal(antes.unidade, 6);
  // Ausente em dois dias que não trabalhou: sobe a parte dela nos dois, 2 + 2.
  const naoTrabalhou = saldos(com({ f: ausencia('ana', '2026-12-02', '2026-12-03') }), '2027-01');
  assert.equal(naoTrabalhou.unidade, 6);
  assert.equal(naoTrabalhou.total.ana - antes.total.ana, 4);
  // Ausente no dia que trabalhou: valia 6 − 2; ausente, vale o dia inteiro, 6.
  const trabalhou = saldos(com({ f: ausencia('ana', '2026-12-01', '2026-12-01') }), '2027-01');
  assert.equal(trabalhou.total.ana - antes.total.ana, 2);
  // No mês que se monta vale o mesmo: em janeiro em rodízio, 04/01 é da Ana e 05/01 do Bruno.
  const janeiro = rodizio(diasDoMes('2027-01'), ['ana', 'bruno', 'carla']);
  const depoisDaAna = (ausencias) => balancoDoMes(com(ausencias), '2027-01', janeiro).pessoas[0].depois.total;
  const semAusencia = depoisDaAna({});
  assert.equal(depoisDaAna({ f: ausencia('ana', '2027-01-05', '2027-01-05') }) - semAusencia, 2, 'não trabalhou: a parte dela');
  assert.equal(depoisDaAna({ f: ausencia('ana', '2027-01-04', '2027-01-04') }) - semAusencia, 2, 'trabalhou: o dia inteiro');
});

test('F3: quem volta de férias de 14 a 21 dias fica a até 3 dias do menor saldo dos outros', () => {
  // Janeiro e fevereiro de 2027 pela sugestão; em março, uma pessoa sai de férias, do começo ou até o fim do mês, e a
  // sugestão de março é aceita. Controle negativo: dividir a parte entre todos faz as férias virarem dívida.
  const historia = simular(documento(), ['2027-01', '2027-02']);
  const quebras = [];
  for (const pessoa of ['ana', 'bruno', 'carla']) {
    for (let duracao = 14; duracao <= 21; duracao += 1) {
      for (const inicio of ['2027-03-01', somarDias('2027-03-31', 1 - duracao)]) {
        const doc = { ...historia, ausencias: { ferias: ausencia(pessoa, inicio, somarDias(inicio, duracao - 1)) } };
        const { dias } = sugerirEscala(doc, '2027-03', antesDoMes('2027-03'));
        const balanco = balancoDoMes(doc, '2027-03', dias);
        const daPessoa = balanco.pessoas.find((linha) => linha.pessoa === pessoa).depois.total;
        const menorDosOutros = Math.min(...balanco.pessoas.filter((linha) => linha.pessoa !== pessoa).map((linha) => linha.depois.total));
        const distancia = Math.abs(daPessoa - menorDosOutros) / balanco.unidade;
        if (distancia > 3) quebras.push(`${pessoa}, ${duracao} dias de ${inicio}: ${distancia.toFixed(2)} dias`);
      }
    }
  }
  assert.deepEqual(quebras, []);
});

test('F4: em 2027 simulado mês a mês, com os 16 feriados e ausências esparsas, os feriados de cada um diferem em até 2', () => {
  // Controle negativo: J sem JF deixa os feriados caírem onde o total mandar.
  const sorte = sorteador(20270601);
  const ausencias = {};
  for (const pessoa of ['ana', 'bruno', 'carla']) {
    for (let vez = 0; vez < 3; vez += 1) {
      const inicio = somarDias('2027-01-01', sorte.inteiro(360));
      ausencias[`${pessoa}-${vez}`] = ausencia(pessoa, inicio, somarDias(inicio, sorte.inteiro(5)));
    }
  }
  const meses = ['2026-12', ...Array.from({ length: 12 }, (_, indice) => `2027-${String(indice + 1).padStart(2, '0')}`)];
  const doc = simular(documento({ ausencias }), meses);
  const feriados = [...feriadosAtivos(doc, '2027-01-01', '2027-12-31')];
  assert.equal(feriados.length, 16);
  const contagem = ['ana', 'bruno', 'carla'].map((pessoa) => feriados.filter((dia) => aceitaNoDia(doc, dia) === pessoa).length);
  assert.ok(Math.max(...contagem) - Math.min(...contagem) <= 2, `feriados de Ana, Bruno e Carla: ${contagem}`);
});

/** Um mês em rodízio com algumas trocas ao acaso: saldos perto de zero, mas não iguais. */
function rodizioPerturbado(sorte, mes, ids) {
  const dias = rodizio(diasDoMes(mes), ids, sorte.inteiro(ids.length));
  const lista = Object.keys(dias);
  for (let trocas = sorte.inteiro(5); trocas > 0; trocas -= 1) dias[sorte.escolher(lista)] = sorte.escolher(ids);
  return dias;
}

test('F1b (medido): sem ausência e sem fixo, com os saldos de antes entre −3 e +3, a diferença depois fica em até 3 dias', () => {
  // Hipótese do plano: a semente que quebrar vira caso fixo e é investigada antes de mexer no limite.
  const sorte = sorteador(20270301);
  let medidos = 0;
  const quebras = [];
  for (let caso = 0; caso < 150; caso += 1) {
    const ids = IDS.slice(0, 2 + sorte.inteiro(3));
    const pessoas = Object.fromEntries(ids.map((id, ordem) => [id, cadastro(id, ordem)]));
    const mes = `2027-${String(1 + sorte.inteiro(12)).padStart(2, '0')}`;
    let doc = documento({ pessoas });
    for (let atras = 1 + sorte.inteiro(2); atras >= 1; atras -= 1) doc = aceitar(doc, rodizioPerturbado(sorte, mesAntes(mes, atras), ids));
    const antes = saldos(doc, mes);
    if (Object.values(antes.total).some((saldo) => Math.abs(saldo) > 3 * antes.unidade)) continue;
    medidos += 1;
    const { dias } = sugerirEscala(doc, mes, antesDoMes(mes));
    const depois = balancoDoMes(doc, mes, dias).pessoas.map((linha) => linha.depois.total);
    const diferenca = (Math.max(...depois) - Math.min(...depois)) / antes.unidade;
    if (diferenca > 3) quebras.push(`caso ${caso} (${mes}, ${ids.length} pessoas): ${diferenca.toFixed(2)} dias`);
  }
  assert.ok(medidos >= 60, `casos medidos: ${medidos}`);
  assert.deepEqual(quebras, []);
});

// ---------------------------------------------------------------- Histórias

test('H1: as férias de duas semanas da Ana, de 4 a 17/1/2027', () => {
  // Controle negativo: dividir a parte entre todos (as férias viram dívida) dá mais dias à Ana em fevereiro.
  const dezembro = simular(documento(), ['2026-12']);
  const doc = { ...dezembro, ausencias: { ferias: ausencia('ana', '2027-01-04', '2027-01-17') } };
  const { dias } = sugerirEscala(doc, '2027-01', antesDoMes('2027-01'));
  assert.ok(diasSeguidos('2027-01-04', 14).every((dia) => dias[dia] !== 'ana'), 'a Ana não tem dia nas férias');
  const blocos = [donoDe(dias, diasSeguidos('2027-01-08', 3)), donoDe(dias, diasSeguidos('2027-01-15', 3))];
  assert.deepEqual([...blocos].sort(), ['bruno', 'carla'], `os blocos de 8 e de 15: ${blocos}`);
  const [ana, bruno, carla] = ['ana', 'bruno', 'carla'].map((pessoa) => contar(dias, pessoa));
  assert.ok(ana >= 5 && ana <= 7, `a Ana tem ${ana} dias em janeiro`);
  assert.ok(bruno >= 11 && bruno <= 14 && carla >= 11 && carla <= 14, `Bruno ${bruno} e Carla ${carla} em janeiro`);
  assert.ok(Math.abs(bruno - carla) <= 2, `Bruno ${bruno} e Carla ${carla}`);
  const fevereiro = sugerirEscala(aceitar(doc, dias), '2027-02', antesDoMes('2027-02')).dias;
  const anaEmFevereiro = contar(fevereiro, 'ana');
  assert.ok(anaEmFevereiro >= 8 && anaEmFevereiro <= 11, `a Ana tem ${anaEmFevereiro} dias em fevereiro`);
});

test('H2: o Carnaval, de sexta 5 a terça 9/2/2027, fica com quem está mais atrás nos feriados', () => {
  // Dezembro e janeiro pela sugestão: o Natal e o 1/1 ficam com duas pessoas, e a terceira fica mais atrás.
  // Controle negativo: J sem JF; sem a emenda; sem a penalidade de dias seguidos (a quinta 4 ou a quarta 10 emenda).
  const doc = simular(documento(), ['2026-12', '2027-01']);
  const antes = saldos(doc, '2027-02').feriados;
  const menorSaldo = Math.min(...Object.values(antes));
  const atrasadas = Object.keys(antes).filter((pessoa) => antes[pessoa] === menorSaldo);
  assert.equal(atrasadas.length, 1, `uma pessoa só mais atrás nos feriados: ${JSON.stringify(antes)}`);
  const [atrasada] = atrasadas;
  const { dias } = sugerirEscala(doc, '2027-02', antesDoMes('2027-02'));
  assert.equal(donoDe(dias, diasSeguidos('2027-02-05', 5)), atrasada, 'o Carnaval inteiro');
  assert.notEqual(dias['2027-02-04'], atrasada, 'a quinta 4 com outra pessoa');
  assert.notEqual(dias['2027-02-10'], atrasada, 'a quarta 10 com outra pessoa');
  const total = contar(dias, atrasada);
  assert.ok(total >= 8 && total <= 11, `${atrasada} tem ${total} dias em fevereiro`);
});

test('H3: Corpus Christi, de quinta 27 a domingo 30/5/2027, com uma pessoa só, e a quarta 26 e a segunda 31 com outras', () => {
  // Controle negativo: sem a emenda, a quinta 27 sai do bloco; sem a penalidade de dias seguidos, a quarta ou a
  // segunda emenda.
  const doc = simular(documento(), ['2027-01', '2027-02', '2027-03', '2027-04']);
  const { dias } = sugerirEscala(doc, '2027-05', antesDoMes('2027-05'));
  const dona = donoDe(dias, diasSeguidos('2027-05-27', 4));
  assert.ok(dona, 'de quinta a domingo com uma pessoa só');
  assert.notEqual(dias['2027-05-26'], dona, 'a quarta 26 com outra pessoa');
  assert.notEqual(dias['2027-05-31'], dona, 'a segunda 31 com outra pessoa');
});

/**
 * Abril de 2027 aceito, em rodízio a partir da Ana (dez dias para cada um),
 * com dois feriados: Tiradentes (21/4) e um marcado em 14/4. A sexta 30/4 é
 * da Carla.
 */
function abrilAceito({ catorze, vinteEUm, ausencias = {}, feriados = {} }) {
  const abril = { ...rodizio(diasDoMes('2027-04'), ['ana', 'bruno', 'carla']), '2027-04-14': catorze, '2027-04-21': vinteEUm };
  assert.equal(abril['2027-04-30'], 'carla');
  return documento({ dias: abril, ausencias, feriados: { '2027-04-14': marcado('Ponto facultativo', true), ...feriados } });
}

test('H4: 1/5 no sábado: com a sexta 30/4 da Carla na escala aceita, 1 e 2/5 ficam com ela', () => {
  // A âncora vem antes do saldo de feriados: a Carla está à frente nos feriados e fica com o bloco.
  // Controle negativo: tirar Q do custo, ou não ler o vizinho na escala aceita.
  const doc = abrilAceito({ catorze: 'carla', vinteEUm: 'bruno' });
  const { dias } = sugerirEscala(doc, '2027-05', antesDoMes('2027-05'));
  assert.equal(donoDe(dias, ['2027-05-01', '2027-05-02']), 'carla');
});

test('H4: com a Carla ausente em 1 e 2/5, decide o saldo de feriados', () => {
  // Maio só com o 1/5 de feriado (5/5 e Corpus Christi desligados), para o saldo de feriados decidir sozinho. Com o
  // 14/4 da Carla e o 21/4 do Bruno, a Ana está mais atrás; com o 21/4 da Ana, o Bruno.
  // Controle negativo: J sem JF deixa o total decidir.
  const deMaio = {
    ausencias: { ferias: ausencia('carla', '2027-05-01', '2027-05-02') },
    feriados: { '2027-05-05': marcado('Emancipação de Montenegro', false), '2027-05-27': marcado('Corpus Christi', false) },
  };
  for (const [vinteEUm, esperada] of [['bruno', 'ana'], ['ana', 'bruno']]) {
    const doc = abrilAceito({ catorze: 'carla', vinteEUm, ...deMaio });
    const atrasos = saldos(doc, '2027-05').feriados;
    assert.ok(atrasos[esperada] < Math.min(...Object.keys(atrasos).filter((p) => p !== esperada).map((p) => atrasos[p])));
    const { dias } = sugerirEscala(doc, '2027-05', antesDoMes('2027-05'));
    assert.equal(donoDe(dias, ['2027-05-01', '2027-05-02']), esperada, `com o 21/4 de ${vinteEUm}`);
  }
});

test('H5: um bloco sem ninguém disponível nos três dias se divide no menor número de trechos, com aviso', () => {
  // Sexta 8/1: só o Bruno pode; sábado 9: Ana e Bruno; domingo 10: só a Ana. Corta da esquerda no maior trecho com
  // alguém em comum: 8 e 9 com o Bruno, 10 com a Ana. Controle negativo: cortar a cada mudança de quem pode dá três
  // trechos (o sábado sozinho), mesmo que o saldo ponha o sábado com o Bruno.
  const doc = documento({
    ausencias: {
      a: ausencia('ana', '2027-01-08', '2027-01-08'),
      b: ausencia('bruno', '2027-01-10', '2027-01-10', 'indisponivel'),
      c: ausencia('carla', '2027-01-08', '2027-01-10'),
    },
  });
  const { dias, avisos, unidades } = sugerirEscala(doc, '2027-01', antesDoMes('2027-01'));
  assert.deepEqual([dias['2027-01-08'], dias['2027-01-09'], dias['2027-01-10']], ['bruno', 'bruno', 'ana']);
  assert.deepEqual(unidades.filter((unidade) => unidade.dias[0] >= '2027-01-08' && unidade.dias[0] <= '2027-01-10'), [
    { dias: ['2027-01-08', '2027-01-09'], candidatos: ['bruno'], pessoa: 'bruno', bloco: true },
    { dias: ['2027-01-10'], candidatos: ['ana'], pessoa: 'ana', bloco: true },
  ]);
  assert.deepEqual(avisos, [{ tipo: 'bloco-dividido', dias: ['2027-01-08', '2027-01-09', '2027-01-10'] }]);
});

test('H6: num dia com todos ausentes, o dia fica sem ninguém, com aviso', () => {
  const doc = documento({
    ausencias: {
      a: ausencia('ana', '2027-01-20', '2027-01-20'),
      b: ausencia('bruno', '2027-01-18', '2027-01-22'),
      c: ausencia('carla', '2027-01-20', '2027-01-21', 'indisponivel'),
    },
  });
  const { dias, avisos } = sugerirEscala(doc, '2027-01', antesDoMes('2027-01'));
  assert.equal(dias['2027-01-20'], null);
  assert.deepEqual(avisos, [{ tipo: 'todos-ausentes', dia: '2027-01-20' }]);
  // No mesmo dia, o fixo descartado vem antes do dia sem ninguém.
  // Controle negativo: inverter a ordem dos tipos de aviso falha aqui.
  const comFixo = sugerirEscala(doc, '2027-01', antesDoMes('2027-01'), { '2027-01-20': 'ana' });
  assert.deepEqual(comFixo.avisos, [
    { tipo: 'fixo-descartado', dia: '2027-01-20', pessoa: 'ana', motivo: 'ausente' },
    { tipo: 'todos-ausentes', dia: '2027-01-20' },
  ]);
});

test('sugerirEscala: sem ninguém no revezamento, o mês fica sem ninguém e sem aviso de todos ausentes', () => {
  // A tela não deve dizer "Todos estão ausentes" quando não há ninguém.
  // Controle negativo: avisar o dia sem ninguém disponível também sem pessoas dá 31 avisos em março.
  for (const pessoas of [{}, { velho: cadastro('Velho', 0, true) }]) {
    const { dias, avisos } = sugerirEscala(documento({ pessoas }), '2027-03', antesDoMes('2027-03'));
    assert.deepEqual(Object.values(dias), Array(31).fill(null));
    assert.deepEqual(avisos, []);
  }
});

test('H7: com dez dias fixos para a Ana, os livres vão para os outros, e o balanço mostra a diferença', () => {
  // Fevereiro de 2027 (28 dias, a parte de cada um é 9 1/3), sem história: os dez fixos já põem a Ana à frente, em
  // 10·6 − 28·2 = +4 sextos. Os 18 livres não se dividem 9 e 9: com os blocos de 3 dias alternados, o 9 e 9 obriga dois
  // pares de dias seguidos entre 22 e 26/02, e cada par vale um dia de saldo; o J prefere 10 e 8 (medido em 2026-12-03),
  // e quem fica com 10 empata com a Ana. Controle negativo: um fixo que a sugestão sobrescreve, ou um livre dado à Ana.
  const fixos = Object.fromEntries(['01', '02', '03', '04', '10', '11', '15', '16', '17', '18'].map((dia) => [`2027-02-${dia}`, 'ana']));
  const doc = documento();
  const { dias, avisos } = sugerirEscala(doc, '2027-02', antesDoMes('2027-02'), fixos);
  assert.deepEqual(avisos, []);
  assert.deepEqual(Object.keys(dias).filter((dia) => dias[dia] === 'ana'), Object.keys(fixos));
  assert.ok(Object.keys(dias).every((dia) => fixos[dia] === 'ana' || ['bruno', 'carla'].includes(dias[dia])));
  const [ana, bruno, carla] = balancoDoMes(doc, '2027-02', dias).pessoas;
  assert.deepEqual([ana.pessoa, ana.dias, ana.depois.total], ['ana', 10, 4], 'a Ana fica 2/3 de dia à frente');
  assert.equal(bruno.dias + carla.dias, 18);
  for (const outra of [bruno, carla]) {
    assert.equal(outra.depois.total, 6 * outra.dias - 56, `${outra.pessoa}: o saldo depois é o dos dias que ficou`);
    assert.ok(outra.depois.total <= ana.depois.total, `${outra.pessoa} não passa a Ana`);
  }
});

test('H9: um fixo no sábado puxa a sexta e o domingo no "Sugerir de novo"', () => {
  // Controle negativo: tirar Q do custo deixa a sexta e o domingo com quem tinha o bloco.
  const doc = simular(documento(), ['2026-12']);
  const agora = antesDoMes('2027-01');
  const primeira = sugerirEscala(doc, '2027-01', agora).dias;
  const dona = donoDe(primeira, diasSeguidos('2027-01-08', 3));
  assert.ok(dona, 'a primeira sugestão dá o bloco de 8 a 10 a uma pessoa só');
  const outra = ['ana', 'bruno', 'carla'].find((pessoa) => pessoa !== dona);
  const { dias, avisos } = sugerirEscala(doc, '2027-01', agora, { '2027-01-09': outra });
  assert.deepEqual(avisos, []);
  assert.equal(donoDe(dias, diasSeguidos('2027-01-08', 3)), outra);
});

// ---------------------------------------------------------------- Outras equipes (formato 8)

// O plantão em outra equipe conta como indisponível (decisão do dono do projeto, 2026-12-10): a mesma conta de uma
// ausência "indisponível" nos dias que ele cruza, só para quem está no revezamento (dominio/vinculos.js).

const PREDIAL = 'angelo/sobreavisado-dados/predial.json';
const FROTA = 'angelo/sobreavisado-dados/frota.json';

/** A escala de outra equipe como as telas a passam: o arquivo, o nome e o documento, com a hora e os dias dados. */
function outraEquipe(equipe, nome, { horaPassagem = '08:00', dias = {}, pessoas = { bruno: cadastro('Bruno', 0), carla: cadastro('Carla', 1) } } = {}) {
  return { equipe, nome, documento: { ...documento({ pessoas, dias, horaPassagem }), vinculos: {} } };
}

/** O documento com a marca de que `pessoa` também está na equipe do arquivo `equipe`. */
function comVinculo(doc, pessoa, equipe, nome) {
  return { ...doc, vinculos: { ...(doc.vinculos ?? {}), [`${pessoa}/${equipe}`]: { nome, pessoa, ativo: true, t: 1, por: 'x' } } };
}

/** Fevereiro de 2027 em rodízio, a história que a janela de março lê. */
const HISTORIA_DE_MARCO = rodizio(diasDoMes('2027-02'), ['ana', 'bruno', 'carla']);

/** Todos os dias de `inicio` a `fim`, para os dias de plantão de lá. */
const plantaoDe = (pessoa, inicio, fim) => Object.fromEntries(diasSeguidos(inicio, 1 + Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000)).map((dia) => [dia, pessoa]));

// Controle negativo: não somar os dias ocupados fora às ausências em contextoDoMes (a equivalência falha no saldo da
// janela e na sugestão).
test('justiça: o plantão em outra equipe pesa como uma ausência "indisponível" nos mesmos dias, na janela e no mês', () => {
  const mes = '2027-03';
  const agora = antesDoMes(mes);
  const predial = outraEquipe(PREDIAL, 'Predial', { dias: { ...plantaoDe('bruno', '2027-02-10', '2027-02-14'), ...plantaoDe('bruno', '2027-03-08', '2027-03-12') } });
  const comPlantao = comVinculo(documento({ dias: HISTORIA_DE_MARCO }), 'bruno', PREDIAL, 'Predial');
  const comAusencia = documento({
    dias: HISTORIA_DE_MARCO,
    ausencias: {
      f1: ausencia('bruno', '2027-02-10', '2027-02-14', 'indisponivel'),
      f2: ausencia('bruno', '2027-03-08', '2027-03-12', 'indisponivel'),
    },
  });
  const escalas = [predial];
  assert.deepEqual(saldos(comPlantao, mes, escalas), saldos(comAusencia, mes));
  assert.notDeepEqual(saldos(comPlantao, mes, escalas), saldos(comPlantao, mes), 'sem a escala de lá, a janela conta diferente');
  const sugestao = sugerirEscala(comPlantao, mes, agora, {}, escalas);
  assert.deepEqual(sugestao, sugerirEscala(comAusencia, mes, agora));
  assert.deepEqual(balancoDoMes(comPlantao, mes, sugestao.dias, escalas), balancoDoMes(comAusencia, mes, sugestao.dias));
  assert.deepEqual(custoDaEscala(comPlantao, mes, agora, sugestao.dias, {}, escalas), custoDaEscala(comAusencia, mes, agora, sugestao.dias));
  for (const dia of diasSeguidos('2027-03-08', 5)) assert.notEqual(sugestao.dias[dia], 'bruno', `${dia}: o Bruno está na Predial`);
});

// Controle negativo: conferir só o mesmo dia de lá (a sugestão daria o dia 11 ao Bruno).
test('justiça: com a passagem às 18:00 lá e às 08:00 aqui, um dia de plantão lá tira dois dias aqui', () => {
  const mes = '2027-03';
  const agora = antesDoMes(mes);
  const predial = outraEquipe(PREDIAL, 'Predial', { horaPassagem: '18:00', dias: { '2027-03-10': 'bruno' } });
  const comPlantao = comVinculo(documento({ dias: HISTORIA_DE_MARCO }), 'bruno', PREDIAL, 'Predial');
  const comAusencia = documento({ dias: HISTORIA_DE_MARCO, ausencias: { f1: ausencia('bruno', '2027-03-10', '2027-03-11', 'indisponivel') } });
  const sugestao = sugerirEscala(comPlantao, mes, agora, {}, [predial]);
  assert.deepEqual(sugestao, sugerirEscala(comAusencia, mes, agora));
  assert.notEqual(sugestao.dias['2027-03-10'], 'bruno');
  assert.notEqual(sugestao.dias['2027-03-11'], 'bruno');
});

// Controle negativo: percorrer `escalas` na ordem em que chegam ao montar o contexto (a sugestão passa a depender dela).
test('justiça: I5 com outras equipes: a mesma entrada, em qualquer ordem das escalas, dá a mesma sugestão', () => {
  const mes = '2027-03';
  const agora = antesDoMes(mes);
  const predial = outraEquipe(PREDIAL, 'Predial', { dias: plantaoDe('bruno', '2027-03-05', '2027-03-07') });
  const frota = outraEquipe(FROTA, 'Frota', { horaPassagem: '07:00', dias: plantaoDe('carla', '2027-03-19', '2027-03-21') });
  const doc = comVinculo(comVinculo(documento({ dias: HISTORIA_DE_MARCO }), 'bruno', PREDIAL, 'Predial'), 'carla', FROTA, 'Frota');
  const fixos = { '2027-03-15': 'ana' };
  assert.deepEqual(sugerirEscala(doc, mes, agora, fixos, [predial, frota]), sugerirEscala(doc, mes, agora, fixos, [frota, predial]));
  assert.deepEqual(saldos(doc, mes, [predial, frota]), saldos(doc, mes, [frota, predial]));
});

// Controle negativo: dar ao fixo descartado por outra equipe o motivo 'ausente' (a tela diria que a pessoa marcou
// férias), ou dar 'outra-equipe' a quem também está ausente.
test('justiça: o fixo de quem está de plantão em outra equipe deixa de ser fixo, com o motivo e a equipe', () => {
  const mes = '2027-03';
  const agora = antesDoMes(mes);
  const predial = outraEquipe(PREDIAL, 'Predial', { dias: { '2027-03-10': 'bruno', '2027-03-11': 'bruno' } });
  const doc = comVinculo(documento({ dias: HISTORIA_DE_MARCO, ausencias: { f1: ausencia('bruno', '2027-03-11', '2027-03-11') } }), 'bruno', PREDIAL, 'Predial');
  const { avisos, dias } = sugerirEscala(doc, mes, agora, { '2027-03-10': 'bruno', '2027-03-11': 'bruno' }, [predial]);
  assert.deepEqual(avisos.filter((aviso) => aviso.tipo === 'fixo-descartado'), [
    { tipo: 'fixo-descartado', dia: '2027-03-10', pessoa: 'bruno', motivo: 'outra-equipe', equipe: 'Predial' },
    { tipo: 'fixo-descartado', dia: '2027-03-11', pessoa: 'bruno', motivo: 'ausente' },
  ]);
  assert.notEqual(dias['2027-03-10'], 'bruno');
});

// Uma marca numa equipe que o aparelho não lê não muda a conta: quem bloqueia é o Propor e o Publicar
// (rascunho.js, conferirRascunho), com a frase que pede consulta.
test('justiça: a marca de uma equipe que o aparelho não lê não muda a conta', () => {
  const mes = '2027-03';
  const agora = antesDoMes(mes);
  const base = documento({ dias: HISTORIA_DE_MARCO });
  const marcado = comVinculo(base, 'bruno', FROTA, 'Frota');
  assert.deepEqual(sugerirEscala(marcado, mes, agora, {}, []), sugerirEscala(base, mes, agora));
  assert.deepEqual(saldos(marcado, mes, []), saldos(base, mes));
});

// Controle negativo: somar o plantão de fora também para quem saiu do revezamento (a parte dos outros na janela muda).
test('justiça: quem saiu do revezamento não fica indisponível pelo plantão em outra equipe, como não fica pela ausência', () => {
  const mes = '2027-03';
  const pessoas = { ...TRES, velho: cadastro('Velho', 3, true) };
  const historia = rodizio(diasDoMes('2027-02'), ['ana', 'bruno', 'carla', 'velho']);
  const predial = outraEquipe(PREDIAL, 'Predial', { dias: plantaoDe('velho', '2027-02-01', '2027-02-20'), pessoas: { velho: cadastro('Velho', 0) } });
  const doc = comVinculo(documento({ pessoas, dias: historia }), 'velho', PREDIAL, 'Predial');
  assert.deepEqual(saldos(doc, mes, [predial]), saldos(doc, mes));
});
