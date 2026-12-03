/**
 * Testes de app/js/dominio/propostas.js: a escala nova de um mês, que só
 * passa a valer quando todos os envolvidos aceitam.
 *
 * O "agora" é a quinta 03/12/2026, às 12:00, com a passagem às 08:00: 01 e
 * 02/12 já estão encerrados, o 03/12 está em curso e janeiro está inteiro pela
 * frente. DEPOIS é uma semana mais tarde, com 01 a 09/12 encerrados.
 *
 * A escala de referência:
 *   aceita, dezembro e janeiro: rodízio diário Ana, Bruno, Carla a partir do
 *     dia 1 (janeiro: Ana 1, 4, 7...; Bruno 2, 5, 8...; Carla 3, 6, 9...)
 *   PROPOSTA de janeiro: a aceita com 04 e 05/01 trocados (04 Bruno, 05 Ana);
 *     a Carla fica com os mesmos dias
 *   Velho saiu do revezamento.
 *
 * Cada regra tem um caso que a viola sozinha; o controle negativo de cada
 * teste (a mutação do código que o faz falhar) vem no comentário dele.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { somarDias } from '../app/js/dominio/datas.js';
import { normalizarDocumento } from '../app/js/dominio/escala.js';
import { mesclar } from '../app/js/dominio/mesclagem.js';
import {
  aceitarProposta, descartarProposta, efetivarPropostas, envolvidos, propostaDoModelo, rebasearProposta, salvarProposta,
  situacaoDaProposta, validarDiaDaProposta,
} from '../app/js/dominio/propostas.js';

const AGORA = new Date(2026, 11, 3, 12, 0);
const DEPOIS = new Date(2026, 11, 10, 12, 0);
const ORDEM = ['ana', 'bruno', 'carla'];
const JAN = '2027-01';
const DEZ = '2026-12';

const carimbo = (t, por = `cel-${t}`) => ({ t, por });

/** `quantos` dias seguidos a partir de `inicio`. */
function seguidos(inicio, quantos) {
  return Array.from({ length: quantos }, (_, indice) => somarDias(inicio, indice));
}

const JANEIRO = seguidos('2027-01-01', 31);
const DEZEMBRO = seguidos('2026-12-01', 31);

/** O rodízio diário: o dia de índice i (do 0) fica com ORDEM[(i + passo) % 3]. */
function rodizio(dias, passo = 0) {
  return Object.fromEntries(dias.map((dia, indice) => [dia, ORDEM[(indice + passo) % 3]]));
}

const ACEITA_JAN = rodizio(JANEIRO);
const ACEITA_DEZ = rodizio(DEZEMBRO);
/** A proposta de janeiro: a aceita com 04 e 05/01 trocados entre Ana e Bruno. */
const PROPOSTA = Object.freeze({ ...ACEITA_JAN, '2027-01-04': 'bruno', '2027-01-05': 'ana' });

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, tipo, t = 1, removida = false) => ({ pessoa, inicio, fim, tipo, removida, t, por: 'x' });

/** Os registros de `dias` de um mapa dia -> pessoa, todos com o carimbo inicial. */
function registros(mapa) {
  return Object.fromEntries(Object.entries(mapa).map(([dia, p]) => [dia, { p, t: 1, por: 'x' }]));
}

function base() {
  return {
    formato: 2,
    leitura: 1,
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2), velho: cadastro('Velho', 3, true) },
    dias: registros({ ...ACEITA_DEZ, ...ACEITA_JAN }),
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    modelo: null,
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias: {},
  };
}

/** Os dias de uma pessoa num mapa dia -> pessoa, em ordem. */
function diasDe(mapa, pessoa) {
  return Object.keys(mapa).filter((dia) => mapa[dia] === pessoa).sort();
}

/** A escala aceita de uma lista de dias, como mapa dia -> pessoa. */
function aceitaDe(documento, dias) {
  return Object.fromEntries(dias.map((dia) => [dia, documento.dias[dia]?.p ?? null]));
}

/** A PROPOSTA de janeiro gravada pela Ana, que conta como aceite dela. */
function comProposta() {
  return salvarProposta(base(), JAN, PROPOSTA, 'ana', AGORA, carimbo(100, 'cel-ana'));
}

/** A PROPOSTA de janeiro aceita por todos: pronta para efetivar. */
function pronta() {
  let documento = comProposta();
  documento = aceitarProposta(documento, JAN, 'bruno', AGORA, carimbo(101, 'cel-bruno')).documento;
  documento = aceitarProposta(documento, JAN, 'carla', AGORA, carimbo(102, 'cel-carla')).documento;
  return documento;
}

/** Troca dois dias na escala aceita, como o aceite de um pedido faria, com o carimbo `t`. */
function comTroca(documento, a, b, t) {
  const [pessoaA, pessoaB] = [documento.dias[a].p, documento.dias[b].p];
  return {
    ...documento,
    dias: { ...documento.dias, [a]: { p: pessoaB, t, por: 'cel-troca' }, [b]: { p: pessoaA, t, por: 'cel-troca' } },
  };
}

/** A situação sem proposta pendente: nada a esperar. */
const NADA_A_ESPERAR = { desatualizada: false, conflitos: [], aceitaram: [], faltam: [], pronta: false };

test('propostas: o documento de referência é um documento válido', () => {
  // Confere o arnês: se a referência não atravessasse a normalização, a ida e volta mais abaixo não provaria nada.
  assert.deepEqual(normalizarDocumento(base()), base());
  assert.deepEqual(diasDe(PROPOSTA, 'carla'), diasDe(ACEITA_JAN, 'carla'), 'a Carla tem os mesmos dias nas duas versões');
});

// --- salvarProposta ---

test('propostas: salvar grava o mês inteiro, a base e o aceite do autor, e só carimba esses dois', () => {
  const doc = base();
  const antes = structuredClone(doc);
  const entrada = { ...PROPOSTA };
  const novo = salvarProposta(doc, JAN, entrada, 'ana', AGORA, carimbo(100, 'cel-ana'));

  assert.deepEqual(doc, antes, 'o documento recebido não muda');
  assert.deepEqual(entrada, PROPOSTA, 'os dias recebidos não mudam');
  assert.deepEqual(novo.propostas, {
    [JAN]: { autor: 'ana', dias: PROPOSTA, base: ACEITA_JAN, estado: 'pendente', t: 100, por: 'cel-ana' },
  });
  assert.deepEqual(novo.aceites, { '2027-01/ana': { dias: diasDe(PROPOSTA, 'ana'), t: 100, por: 'cel-ana' } });
  for (const parte of ['pessoas', 'dias', 'ajustes', 'modelo', 'pedidos', 'ausencias']) {
    assert.equal(novo[parte], doc[parte], `${parte} não muda`);
  }
  assert.deepEqual(normalizarDocumento(novo), novo, 'a proposta e o aceite gravados atravessam a normalização');
});

test('propostas: salvar o mesmo conteúdo de novo não carimba nada', () => {
  // Controle: comparando só o carimbo, a segunda gravação carimbaria a proposta e o aceite de novo.
  const doc = comProposta();
  assert.equal(salvarProposta(doc, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(200, 'cel-ana')), doc);
});

test('propostas: quem salva a proposta sem mudar nada grava só o próprio aceite', () => {
  const doc = comProposta();
  const novo = salvarProposta(doc, JAN, { ...PROPOSTA }, 'bruno', AGORA, carimbo(200, 'cel-bruno'));
  assert.equal(novo.propostas, doc.propostas, 'a versão continua a da Ana, com o carimbo dela');
  assert.deepEqual(novo.aceites['2027-01/bruno'], { dias: diasDe(PROPOSTA, 'bruno'), t: 200, por: 'cel-bruno' });
  assert.deepEqual(situacaoDaProposta(novo, JAN, AGORA).aceitaram, ['ana', 'bruno']);
});

test('propostas: o autor conta como tendo aceitado, e quem não tem dia no mês em nenhuma versão não é envolvido', () => {
  // Controles: sem o aceite do autor ao salvar, a Ana fica em `faltam`; com todos os ativos como envolvidos, o Davi entra.
  const doc = base();
  doc.pessoas.davi = cadastro('Davi', 4);
  const salvo = salvarProposta(doc, JAN, PROPOSTA, 'ana', AGORA, carimbo(100));
  assert.deepEqual(envolvidos(salvo, JAN), ['ana', 'bruno', 'carla'], 'o Davi não tem dia em janeiro, nem na aceita nem na proposta');
  const situacao = situacaoDaProposta(salvo, JAN, AGORA);
  assert.deepEqual([situacao.aceitaram, situacao.faltam], [['ana'], ['bruno', 'carla']]);
});

test('propostas: é envolvido quem está no revezamento e tem dia no mês, na escala aceita ou na proposta pendente', () => {
  const doc = base();
  doc.pessoas.davi = cadastro('Davi', 4);
  // O Velho, fora do revezamento, tem o 31/01 na escala aceita.
  doc.dias['2027-01-31'] = { p: 'velho', t: 1, por: 'x' };
  // A proposta passa os dias da Carla ao Davi: a Carla só tem dia na aceita, o Davi só na proposta.
  const comDavi = Object.fromEntries(Object.entries(PROPOSTA).map(([dia, p]) => [dia, p === 'carla' ? 'davi' : p]));
  const salvo = salvarProposta(doc, JAN, comDavi, 'ana', AGORA, carimbo(100));
  assert.deepEqual(envolvidos(salvo, JAN), ['ana', 'bruno', 'carla', 'davi']);
  const descartada = descartarProposta(salvo, JAN, carimbo(200)).documento;
  assert.deepEqual(envolvidos(descartada, JAN), ['ana', 'bruno', 'carla'], 'a proposta descartada não envolve mais ninguém');
  assert.deepEqual(envolvidos(salvo, '2027-02'), [], 'fevereiro não tem dia de ninguém');
});

test('propostas: salvar recusa dias que não cobrem o mês e pessoa ou autor desconhecidos', () => {
  const doc = base();
  const semUltimo = { ...PROPOSTA };
  delete semUltimo['2027-01-31'];
  const ruins = [
    ['sem um dia do mês', semUltimo, 'ana'],
    ['com um dia de fora do mês', { ...PROPOSTA, '2027-02-01': 'ana' }, 'ana'],
    ['com pessoa desconhecida', { ...PROPOSTA, '2027-01-10': 'zeca' }, 'ana'],
    ['com um nome herdado de Object.prototype', { ...PROPOSTA, '2027-01-10': 'constructor' }, 'ana'],
    ['com número no lugar do id', { ...PROPOSTA, '2027-01-10': 42 }, 'ana'],
    ['com um dia indefinido', { ...PROPOSTA, '2027-01-10': undefined }, 'ana'],
    ['que não são um mapa', null, 'ana'],
    ['de um autor desconhecido', PROPOSTA, 'zeca'],
    ['de um autor herdado de Object.prototype', PROPOSTA, 'constructor'],
  ];
  for (const [motivo, dias, autor] of ruins) {
    assert.throws(() => salvarProposta(doc, JAN, dias, autor, AGORA, carimbo(100)), TypeError, motivo);
  }
});

test('propostas: salvar por cima de uma proposta desatualizada não desfaz a troca: o dia que a gravação não mexeu acompanha a escala', () => {
  // Controle: gravando os dias como vieram, a base nova esconderia a troca, e efetivar devolveria o 13/01 à Ana.
  const trocado = comTroca(pronta(), '2027-01-13', '2027-01-14', 200);
  // A Carla edita o 20/01 a partir dos dias gravados na proposta, que não têm a troca.
  const entrada = { ...trocado.propostas[JAN].dias, '2027-01-20': 'carla' };
  const editado = salvarProposta(trocado, JAN, entrada, 'carla', AGORA, carimbo(201, 'cel-carla'));
  assert.deepEqual(editado.propostas[JAN].dias, { ...PROPOSTA, '2027-01-13': 'bruno', '2027-01-14': 'ana', '2027-01-20': 'carla' });

  const situacao = situacaoDaProposta(editado, JAN, AGORA);
  assert.equal(situacao.desatualizada, false);
  assert.deepEqual(situacao.faltam, ['ana', 'bruno'], 'a troca mudou os dias da Ana e do Bruno na proposta');
  let doc = editado;
  for (const pessoa of situacao.faltam) doc = aceitarProposta(doc, JAN, pessoa, AGORA, carimbo(202)).documento;
  const efetivado = efetivarPropostas(doc, AGORA, carimbo(300));
  assert.equal(efetivado.propostas[JAN].estado, 'efetiva');
  assert.deepEqual([efetivado.dias['2027-01-13'].p, efetivado.dias['2027-01-14'].p], ['bruno', 'ana'], 'a troca continua');
  assert.equal(efetivado.dias['2027-01-20'].p, 'carla', 'e a edição da Carla vale');
});

// --- aceitarProposta ---

test('propostas: aceitar grava só o aceite da pessoa, com os dias dela na proposta', () => {
  const doc = comProposta();
  const antes = structuredClone(doc);
  const { documento, motivo } = aceitarProposta(doc, JAN, 'bruno', AGORA, carimbo(101, 'cel-bruno'));
  assert.equal(motivo, null);
  assert.deepEqual(doc, antes, 'o documento recebido não muda');
  assert.deepEqual(documento.aceites, {
    ...doc.aceites,
    '2027-01/bruno': { dias: diasDe(PROPOSTA, 'bruno'), t: 101, por: 'cel-bruno' },
  });
  assert.deepEqual({ ...documento, aceites: null }, { ...doc, aceites: null }, 'só o aceite muda');

  const deNovo = aceitarProposta(documento, JAN, 'bruno', AGORA, carimbo(102, 'cel-bruno'));
  assert.equal(deNovo.documento, documento, 'aceitar de novo a mesma versão não carimba nada');
  assert.equal(deNovo.motivo, null);
});

test('propostas: quem não tem dia na proposta, mas tem na escala aceita, aceita ficar sem dia', () => {
  const semCarla = Object.fromEntries(Object.entries(PROPOSTA).map(([dia, p]) => [dia, p === 'carla' ? 'ana' : p]));
  const doc = salvarProposta(base(), JAN, semCarla, 'ana', AGORA, carimbo(100));
  assert.deepEqual(situacaoDaProposta(doc, JAN, AGORA).faltam, ['bruno', 'carla']);
  const { documento } = aceitarProposta(doc, JAN, 'carla', AGORA, carimbo(101));
  assert.deepEqual(documento.aceites['2027-01/carla'].dias, []);
  assert.deepEqual(situacaoDaProposta(documento, JAN, AGORA).faltam, ['bruno']);
});

test('propostas: aceitar recusa sem proposta pendente e de quem não é envolvido', () => {
  const doc = comProposta();
  const comDavi = { ...doc, pessoas: { ...doc.pessoas, davi: cadastro('Davi', 4) } };
  const casos = [
    ['sem proposta no mês', doc, '2027-02', 'ana', 'sem-proposta'],
    ['quem está no revezamento sem dia no mês', comDavi, JAN, 'davi', 'nao-envolvida'],
    ['quem saiu do revezamento', doc, JAN, 'velho', 'nao-envolvida'],
    ['quem não existe', doc, JAN, 'zeca', 'nao-envolvida'],
    ['um nome herdado de Object.prototype', doc, JAN, 'constructor', 'nao-envolvida'],
    ['__proto__ como pessoa', doc, JAN, '__proto__', 'nao-envolvida'],
    ['proposta descartada', descartarProposta(doc, JAN, carimbo(200)).documento, JAN, 'bruno', 'descartada'],
    ['proposta efetiva', efetivarPropostas(pronta(), AGORA, carimbo(300)), JAN, 'bruno', 'efetiva'],
  ];
  for (const [nome, documento, mes, pessoa, esperado] of casos) {
    const resultado = aceitarProposta(documento, mes, pessoa, AGORA, carimbo(400));
    assert.equal(resultado.motivo, esperado, nome);
    assert.equal(resultado.documento, documento, `${nome}: nada muda`);
  }
});

test('propostas: editar o dia do Bruno zera só o aceite do Bruno', () => {
  // Controle: com o aceite preso à versão inteira (vale se for mais novo que a proposta), o da Carla também cairia.
  const doc = pronta();
  assert.equal(situacaoDaProposta(doc, JAN, AGORA).pronta, true, 'antes da edição, todos aceitaram');
  // A Ana fica com o 08/01, que era do Bruno.
  const editado = salvarProposta(doc, JAN, { ...PROPOSTA, '2027-01-08': 'ana' }, 'ana', AGORA, carimbo(103, 'cel-ana'));
  const situacao = situacaoDaProposta(editado, JAN, AGORA);
  assert.deepEqual(situacao.aceitaram, ['ana', 'carla']);
  assert.deepEqual(situacao.faltam, ['bruno']);
  assert.equal(situacao.pronta, false);
  assert.equal(editado.aceites['2027-01/carla'], doc.aceites['2027-01/carla'], 'o aceite da Carla não foi regravado');
  assert.equal(editado.aceites['2027-01/bruno'], doc.aceites['2027-01/bruno'], 'nem o do Bruno, que só deixou de valer');
});

// --- descartarProposta ---

test('propostas: descartar guarda a proposta como descartada, e ela para de esperar aceites', () => {
  const doc = comProposta();
  const { documento, motivo } = descartarProposta(doc, JAN, carimbo(200, 'cel-bruno'));
  assert.equal(motivo, null);
  assert.deepEqual(documento.propostas[JAN], { ...doc.propostas[JAN], estado: 'descartada', t: 200, por: 'cel-bruno' });
  assert.deepEqual({ ...documento, propostas: null }, { ...doc, propostas: null }, 'só a proposta muda');
  assert.deepEqual(situacaoDaProposta(documento, JAN, AGORA), { estado: 'descartada', ...NADA_A_ESPERAR });
  assert.equal(efetivarPropostas(documento, AGORA, carimbo(300)), documento);
  assert.equal(salvarProposta(documento, JAN, PROPOSTA, 'carla', AGORA, carimbo(201)).propostas[JAN].estado, 'pendente',
    'salvar depois de descartar abre uma versão pendente');
});

test('propostas: descartar recusa sem proposta pendente', () => {
  const descartada = descartarProposta(comProposta(), JAN, carimbo(200)).documento;
  const efetiva = efetivarPropostas(pronta(), AGORA, carimbo(300));
  for (const [nome, documento, mes, esperado] of [
    ['sem proposta no mês', descartada, '2027-02', 'sem-proposta'],
    ['já descartada', descartada, JAN, 'descartada'],
    ['já efetiva', efetiva, JAN, 'efetiva'],
  ]) {
    const resultado = descartarProposta(documento, mes, carimbo(400));
    assert.equal(resultado.motivo, esperado, nome);
    assert.equal(resultado.documento, documento, `${nome}: nada muda`);
  }
});

// --- situacaoDaProposta ---

test('propostas: sem proposta pendente, a situação não espera nada', () => {
  assert.deepEqual(situacaoDaProposta(base(), JAN, AGORA), { estado: null, ...NADA_A_ESPERAR });
  const efetiva = efetivarPropostas(pronta(), AGORA, carimbo(300));
  assert.deepEqual(situacaoDaProposta(efetiva, JAN, AGORA), { estado: 'efetiva', ...NADA_A_ESPERAR });
});

test('propostas: uma troca aceita no mês deixa a proposta desatualizada, e efetivar não desfaz a troca', () => {
  // Controle: sem a base (desatualizada sempre falsa), efetivar devolveria o 13/01 à Ana e o 14/01 ao Bruno.
  const doc = pronta();
  assert.notEqual(efetivarPropostas(doc, AGORA, carimbo(300)), doc, 'sem a troca, a proposta estava pronta');
  const trocado = comTroca(doc, '2027-01-13', '2027-01-14', 200);
  const situacao = situacaoDaProposta(trocado, JAN, AGORA);
  assert.equal(situacao.desatualizada, true);
  assert.deepEqual(situacao.faltam, [], 'os dias de cada um na proposta não mudaram: ninguém deixou de aceitar');
  assert.equal(situacao.pronta, false);
  assert.equal(efetivarPropostas(trocado, AGORA, carimbo(300)), trocado, 'nada muda: a troca fica');
});

test('propostas: uma ausência num dia não encerrado da proposta bloqueia a efetivação', () => {
  // Controle: com `pronta` sem olhar os conflitos, efetivar poria a Carla no dia das férias dela.
  const doc = pronta();
  const comAusencia = { ...doc, ausencias: { 'ferias-carla': ausencia('carla', '2027-01-15', '2027-01-15', 'ferias', 200) } };
  const situacao = situacaoDaProposta(comAusencia, JAN, AGORA);
  assert.deepEqual(situacao.conflitos, [{ dia: '2027-01-15', pessoa: 'carla', motivo: 'ausente' }]);
  assert.deepEqual(situacao.faltam, []);
  assert.equal(situacao.pronta, false);
  assert.equal(efetivarPropostas(comAusencia, AGORA, carimbo(300)), comAusencia);
});

test('propostas: quem saiu do revezamento e continua na proposta é conflito, e deixa de ser envolvido', () => {
  const doc = pronta();
  const semBruno = { ...doc, pessoas: { ...doc.pessoas, bruno: { ...doc.pessoas.bruno, removida: true, t: 200 } } };
  const situacao = situacaoDaProposta(semBruno, JAN, AGORA);
  assert.deepEqual(situacao.conflitos, diasDe(PROPOSTA, 'bruno').map((dia) => ({ dia, pessoa: 'bruno', motivo: 'fora-do-revezamento' })));
  assert.deepEqual(situacao.aceitaram, ['ana', 'carla']);
  assert.equal(situacao.pronta, false);
  assert.equal(efetivarPropostas(semBruno, AGORA, carimbo(300)), semBruno);
});

test('propostas: ausência em dia encerrado não é conflito', () => {
  // Proposta de dezembro gravada AGORA: a Ana tem 01/12 (encerrado, copiado da aceita) e 03/12 (em curso).
  const doc = salvarProposta(base(), DEZ, rodizio(DEZEMBRO, 1), 'ana', AGORA, carimbo(100));
  const comAusencia = { ...doc, ausencias: { 'ferias-ana': ausencia('ana', '2026-12-01', '2026-12-03', 'ferias') } };
  assert.deepEqual(situacaoDaProposta(comAusencia, DEZ, AGORA).conflitos, [{ dia: '2026-12-03', pessoa: 'ana', motivo: 'ausente' }]);
});

// --- efetivarPropostas ---

test('propostas: efetivar grava só os dias não encerrados que mudam, e marca a proposta como efetiva', () => {
  // Controle: gravando todos os dias da proposta, os que não mudam seriam carimbados de novo.
  const doc = pronta();
  const antes = structuredClone(doc);
  const efetivado = efetivarPropostas(doc, AGORA, carimbo(300, 'cel-x'));
  assert.deepEqual(doc, antes, 'o documento recebido não muda');
  assert.deepEqual(efetivado.propostas[JAN], { ...doc.propostas[JAN], estado: 'efetiva', t: 300, por: 'cel-x' });
  const mudaram = Object.keys(efetivado.dias).filter((dia) => efetivado.dias[dia] !== doc.dias[dia]);
  assert.deepEqual(mudaram, ['2027-01-04', '2027-01-05']);
  assert.deepEqual(efetivado.dias['2027-01-04'], { p: 'bruno', t: 300, por: 'cel-x' });
  assert.deepEqual(efetivado.dias['2027-01-05'], { p: 'ana', t: 300, por: 'cel-x' });
  assert.equal(efetivado.aceites, doc.aceites);
});

test('propostas: dia sem ninguém na proposta e sem registro na aceita continua sem registro', () => {
  const doc = base();
  delete doc.dias['2027-01-10'];
  const proposta = { ...ACEITA_JAN, '2027-01-10': null, '2027-01-11': null };
  let salvo = salvarProposta(doc, JAN, proposta, 'ana', AGORA, carimbo(100));
  for (const pessoa of ['bruno', 'carla']) salvo = aceitarProposta(salvo, JAN, pessoa, AGORA, carimbo(101)).documento;
  const efetivado = efetivarPropostas(salvo, AGORA, carimbo(300));
  assert.equal(Object.hasOwn(efetivado.dias, '2027-01-10'), false, 'nada a gravar no 10/01');
  assert.deepEqual(efetivado.dias['2027-01-11'], { p: null, t: 300, por: 'cel-300' }, 'o 11/01 tinha o Bruno e fica sem ninguém');
});

test('propostas: uma proposta pronta que não muda dia nenhum vira efetiva, e efetivar de novo não muda nada', () => {
  // Controle: sem conferir que a proposta está pendente, a segunda efetivação recarimbaria a proposta já efetiva.
  let doc = salvarProposta(base(), JAN, ACEITA_JAN, 'ana', AGORA, carimbo(100));
  for (const pessoa of ['bruno', 'carla']) doc = aceitarProposta(doc, JAN, pessoa, AGORA, carimbo(101)).documento;
  const efetivado = efetivarPropostas(doc, AGORA, carimbo(300));
  assert.equal(efetivado.propostas[JAN].estado, 'efetiva');
  assert.equal(efetivado.dias, doc.dias, 'nenhum dia muda');
  assert.equal(efetivarPropostas(efetivado, AGORA, carimbo(301)), efetivado);
});

test('propostas: duas cópias com um aceite cada, mescladas e efetivadas, dão a proposta efetiva', () => {
  // Controle: sem marcar a proposta como efetiva, ela continuaria pendente depois de gravar os dias.
  const doc = comProposta();
  const doBruno = aceitarProposta(doc, JAN, 'bruno', AGORA, carimbo(101, 'cel-bruno')).documento;
  const daCarla = aceitarProposta(doc, JAN, 'carla', AGORA, carimbo(101, 'cel-carla')).documento;
  assert.equal(efetivarPropostas(doBruno, AGORA, carimbo(200)), doBruno, 'sozinha, cada cópia ainda espera um aceite');
  assert.equal(efetivarPropostas(daCarla, AGORA, carimbo(200)), daCarla);

  const efetivado = efetivarPropostas(mesclar(doBruno, daCarla), AGORA, carimbo(200, 'cel-x'));
  assert.equal(efetivado.propostas[JAN].estado, 'efetiva');
  assert.deepEqual(aceitaDe(efetivado, JANEIRO), PROPOSTA);
  assert.equal(efetivarPropostas(efetivado, AGORA, carimbo(201)), efetivado, 'efetivar de novo não muda nada');
});

test('propostas: efetivar trata cada mês por si', () => {
  // Janeiro está pronto; dezembro espera o Bruno e a Carla.
  const doc = salvarProposta(pronta(), DEZ, rodizio(DEZEMBRO, 1), 'ana', AGORA, carimbo(150));
  const efetivado = efetivarPropostas(doc, AGORA, carimbo(300));
  assert.equal(efetivado.propostas[JAN].estado, 'efetiva');
  assert.equal(efetivado.propostas[DEZ], doc.propostas[DEZ], 'dezembro continua pendente, sem carimbo novo');
  assert.deepEqual(aceitaDe(efetivado, DEZEMBRO), ACEITA_DEZ);
});

test('propostas: dia encerrado nunca muda: salvar copia a escala aceita, e efetivar não grava', () => {
  // Controles: salvando o dia encerrado como veio, o 01/12 seria o Bruno; efetivando sem olhar o encerramento,
  // o 05/12 (encerrado em DEPOIS) mudaria.
  const outra = rodizio(DEZEMBRO, 1);
  let doc = salvarProposta(base(), DEZ, outra, 'ana', AGORA, carimbo(100));
  const { dias } = doc.propostas[DEZ];
  assert.deepEqual([dias['2026-12-01'], dias['2026-12-02']], ['ana', 'bruno'], '01 e 02/12, encerrados: os da escala aceita');
  assert.equal(dias['2026-12-03'], outra['2026-12-03'], '03/12, em curso: o proposto');

  for (const pessoa of ['bruno', 'carla']) doc = aceitarProposta(doc, DEZ, pessoa, AGORA, carimbo(101)).documento;
  const efetivado = efetivarPropostas(doc, DEPOIS, carimbo(300));
  assert.equal(efetivado.propostas[DEZ].estado, 'efetiva');
  for (const dia of DEZEMBRO) {
    if (dia < '2026-12-10') assert.equal(efetivado.dias[dia], doc.dias[dia], `${dia}, encerrado em DEPOIS: o mesmo registro`);
    else assert.deepEqual(efetivado.dias[dia], { p: outra[dia], t: 300, por: 'cel-300' }, dia);
  }
});

// --- rebasearProposta ---

test('propostas: refazer uma proposta em dia e sem conflito devolve os dias dela; sem proposta pendente, null', () => {
  const doc = comProposta();
  assert.deepEqual(rebasearProposta(doc, JAN, AGORA), { dias: PROPOSTA, choques: [], substituicoes: [] });
  assert.equal(rebasearProposta(doc, '2027-02', AGORA), null);
  assert.equal(rebasearProposta(descartarProposta(doc, JAN, carimbo(200)).documento, JAN, AGORA), null);
});

test('propostas: refazer leva a mudança da escala, mantém a da proposta e, mudado nos dois, fica com a escala', () => {
  // Controles: mantendo a proposta onde só a escala mudou, a troca de 13 e 14/01 se perderia; dando à proposta
  // o dia mudado nos dois, o 04/01 ficaria com o Bruno e sem choque.
  const proposta = { ...PROPOSTA, '2027-01-20': 'carla' };
  const doc = salvarProposta(base(), JAN, proposta, 'ana', AGORA, carimbo(100));
  // Depois da proposta, a escala aceita muda:
  //   13 e 14/01 trocam entre Ana e Bruno (só a escala mudou);
  //   04/01 passa da Ana para a Carla (a proposta também mudou, para o Bruno: choque);
  //   05/01 passa do Bruno para a Ana (a proposta também mudou, para a mesma Ana: não é choque).
  const trocado = comTroca(doc, '2027-01-13', '2027-01-14', 200);
  const mudado = {
    ...trocado,
    dias: { ...trocado.dias, '2027-01-04': { p: 'carla', t: 200, por: 'x' }, '2027-01-05': { p: 'ana', t: 200, por: 'x' } },
  };
  assert.equal(situacaoDaProposta(mudado, JAN, AGORA).desatualizada, true);

  const refeita = rebasearProposta(mudado, JAN, AGORA);
  assert.deepEqual(refeita, {
    dias: { ...proposta, '2027-01-04': 'carla', '2027-01-05': 'ana', '2027-01-13': 'bruno', '2027-01-14': 'ana' },
    choques: [{ dia: '2027-01-04', proposta: 'bruno', escala: 'carla' }],
    substituicoes: [],
  });
  assert.equal(refeita.dias['2027-01-20'], 'carla', 'o 20/01, mudado só na proposta, fica');

  const salvo = salvarProposta(mudado, JAN, refeita.dias, 'ana', AGORA, carimbo(201));
  assert.equal(situacaoDaProposta(salvo, JAN, AGORA).desatualizada, false, 'salvar o que foi refeito põe a proposta em dia');
});

test('propostas: refazer passa o dia de quem ficou ausente à próxima pessoa disponível, e esvazia o de quem saiu', () => {
  // Controle: sem as substituições, o 06/01 ficaria com a Carla, ausente, e os dias do Bruno com ele.
  const doc = comProposta();
  const mudado = {
    ...doc,
    pessoas: { ...doc.pessoas, bruno: { ...doc.pessoas.bruno, removida: true, t: 200 } },
    ausencias: { 'ferias-carla': ausencia('carla', '2027-01-06', '2027-01-06', 'ferias', 200) },
  };
  const { dias, choques, substituicoes } = rebasearProposta(mudado, JAN, AGORA);
  // Sem o Bruno, a ordem é Ana, Carla: depois da Carla vem a Ana.
  const esperado = Object.fromEntries(Object.entries(PROPOSTA).map(([dia, p]) => [dia, p === 'bruno' ? null : p]));
  esperado['2027-01-06'] = 'ana';
  assert.deepEqual(dias, esperado);
  assert.deepEqual(choques, []);
  assert.deepEqual(substituicoes, [
    { dia: '2027-01-06', de: 'carla', para: 'ana', motivo: 'ausente' },
    ...diasDe(PROPOSTA, 'bruno').map((dia) => ({ dia, de: 'bruno', para: null, motivo: 'fora-do-revezamento' })),
  ].sort((a, b) => (a.dia < b.dia ? -1 : 1)));
  const salvo = salvarProposta(mudado, JAN, dias, 'ana', AGORA, carimbo(201));
  assert.deepEqual(situacaoDaProposta(salvo, JAN, AGORA).conflitos, [], 'salvar o que foi refeito tira os conflitos');
});

test('propostas: salvar o que foi refeito resolve numa vez só, mesmo quando a substituta é quem a proposta já tinha', () => {
  // Controle: com a fusão do dia não mexido valendo também para a versão refeita, o 03/01 voltaria ao Bruno,
  // ausente, e a proposta continuaria em conflito até um segundo "Refazer".
  // O Bruno ganha da Carla o 03/01 numa troca (ela fica com o 02/01) e depois marca férias nesse dia.
  const trocado = comTroca(comProposta(), '2027-01-02', '2027-01-03', 200);
  const mudado = { ...trocado, ausencias: { 'ferias-bruno': ausencia('bruno', '2027-01-03', '2027-01-03', 'ferias', 201) } };
  const refeita = rebasearProposta(mudado, JAN, AGORA);
  // Refazer leva a troca e, com o Bruno ausente, passa o 03/01 à próxima da ordem: a Carla, que a proposta já tinha nele.
  assert.deepEqual([refeita.dias['2027-01-02'], refeita.dias['2027-01-03']], ['carla', 'carla']);
  assert.equal(refeita.dias['2027-01-03'], PROPOSTA['2027-01-03']);
  assert.deepEqual(refeita.substituicoes, [{ dia: '2027-01-03', de: 'bruno', para: 'carla', motivo: 'ausente' }]);

  const salvo = salvarProposta(mudado, JAN, refeita.dias, 'ana', AGORA, carimbo(202));
  assert.deepEqual(salvo.propostas[JAN].dias, refeita.dias, 'a versão refeita é gravada como veio');
  const situacao = situacaoDaProposta(salvo, JAN, AGORA);
  assert.deepEqual([situacao.desatualizada, situacao.conflitos], [false, []]);
});

test('propostas: refazer devolve a escala aceita nos dias que se encerraram', () => {
  const outra = rodizio(DEZEMBRO, 1);
  const doc = salvarProposta(base(), DEZ, outra, 'ana', AGORA, carimbo(100));
  const { dias } = rebasearProposta(doc, DEZ, DEPOIS);
  for (const dia of DEZEMBRO) assert.equal(dias[dia], dia < '2026-12-10' ? ACEITA_DEZ[dia] : outra[dia], dia);
});

// --- validarDiaDaProposta ---

test('propostas: validarDiaDaProposta diz por que a pessoa não pode ficar com o dia', () => {
  const doc = {
    ...base(),
    ausencias: {
      ferias: ausencia('bruno', '2027-01-10', '2027-01-12', 'ferias'),
      indisp: ausencia('carla', '2027-01-11', '2027-01-11', 'indisponivel'),
      cancelada: ausencia('ana', '2027-01-11', '2027-01-11', 'ferias', 1, true),
    },
  };
  // 11/01/2027 é uma segunda.
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'bruno'), 'Bruno está de férias em seg, 11 de jan.');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'carla'), 'Carla está indisponível em seg, 11 de jan.');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'ana'), null, 'a ausência cancelada não conta');
  assert.equal(validarDiaDaProposta(doc, '2027-01-13', 'bruno'), null, 'depois das férias');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', null), null, 'ninguém sempre pode');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'velho'), 'Velho não está no revezamento.');
  for (const estranho of ['zeca', 'constructor', '__proto__']) {
    assert.equal(validarDiaDaProposta(doc, '2027-01-11', estranho), 'Essa pessoa não está no revezamento.', estranho);
  }
  assert.throws(() => validarDiaDaProposta(doc, '2027-02-30', 'ana'), TypeError);
});

// --- o mês que vem de fora ---

test('propostas: o mês "constructor" ou inválido vindo de fora é recusado', () => {
  // Controle: sem a conferência do mês, aceitar e descartar respondem 'sem-proposta', e a situação, estado null.
  const doc = pronta();
  const modelo = { semana: ['carla', 'ana', 'bruno', 'carla', 'ana', 'bruno', 'carla'], girar: true };
  const ruins = [
    'constructor', '__proto__', 'toString', 'hasOwnProperty', '2027-13', '2027-00', '2027-1', '27-01', '2027-01-01',
    ' 2027-01', 'janeiro', '', null, undefined, 202701,
  ];
  for (const mes of ruins) {
    const nome = String(mes);
    assert.throws(() => envolvidos(doc, mes), TypeError, `envolvidos ${nome}`);
    assert.throws(() => situacaoDaProposta(doc, mes, AGORA), TypeError, `situação ${nome}`);
    assert.throws(() => rebasearProposta(doc, mes, AGORA), TypeError, `refazer ${nome}`);
    assert.throws(() => salvarProposta(doc, mes, PROPOSTA, 'ana', AGORA, carimbo(400)), TypeError, `salvar ${nome}`);
    assert.throws(() => propostaDoModelo(doc, modelo, ORDEM, mes, 1), TypeError, `modelo ${nome}`);
    for (const [acao, decidir] of [
      ['aceitar', () => aceitarProposta(doc, mes, 'ana', AGORA, carimbo(400))],
      ['descartar', () => descartarProposta(doc, mes, carimbo(400))],
    ]) {
      const resultado = decidir();
      assert.equal(resultado.motivo, 'mes-invalido', `${acao} ${nome}`);
      assert.equal(resultado.documento, doc, `${acao} ${nome}: nada muda`);
    }
  }
});
