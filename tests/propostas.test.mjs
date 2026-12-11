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
import { tirarDoRevezamento } from '../app/js/dominio/edicao.js';
import { normalizarDocumento } from '../app/js/dominio/escala.js';
import { saldos, sugerirEscala } from '../app/js/dominio/justica.js';
import { mesclar } from '../app/js/dominio/mesclagem.js';
import * as propostas from '../app/js/dominio/propostas.js';

// Os nomes saem do módulo inteiro, e não de um import com nome: uma função que falta falha só no teste que a chama, e
// não no arquivo inteiro. Assim a reprodução de cada defeito roda, e falha pelo motivo dela, antes da correção.
const {
  aceitarProposta, descartarProposta, editarDiaDaProposta, efetivarPropostas, envolvidos, rebasearProposta, salvarProposta,
  situacaoDaProposta, validarDiaDaProposta,
} = propostas;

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
    formato: 10,
    leitura: 1,
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2), velho: cadastro('Velho', 3, true) },
    dias: registros({ ...ACEITA_DEZ, ...ACEITA_JAN }),
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
    pedidos: {},
    propostas: {},
    aceites: {},
    ausencias: {},
    feriados: {},
    propostaHora: null,
    aceitesHora: {},
    convites: {},
    exportacao: null,
    acessos: {},
    vinculos: {},
    descricoes: {},
    identidades: {},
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

/** Congela o valor por dentro: uma gravação nele lança TypeError, e o teste conhece quem mexeu na entrada. */
function congelar(valor) {
  if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    Object.values(valor).forEach(congelar);
  }
  return valor;
}

/** Quem tem o 13 e o 14/01 na escala aceita: a troca que os testes de corrida não podem deixar desfazer. */
const treze = (documento) => [documento.dias['2027-01-13'].p, documento.dias['2027-01-14'].p];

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
  for (const parte of ['pessoas', 'dias', 'ajustes', 'pedidos', 'ausencias']) {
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

// Salvar substitui o mês inteiro (o Propor do construtor e o Refazer): grava os dias que recebe, sem olhar a versão anterior. Quem
// muda um dia edita (editarDiaDaProposta, mais abaixo). Os casos S1 a S5 são os da revisão do passo 5 (ataques 1 a 3).

test('propostas: substituir o mês grava os dias recebidos, haja ou não uma proposta descartada antes (S1)', () => {
  // Controles: com a fusão de três vias de volta em salvarProposta, a proposta descartada faria o 13 e o 14/01
  // seguirem a troca; sem o aceite perder a validade quando um dia da pessoa muda na escala aceita, o aceite que a
  // Ana deu antes da troca valeria para a versão que a desfaz.
  const trocado = comTroca(comProposta(), '2027-01-13', '2027-01-14', 200);
  const descartada = descartarProposta(trocado, JAN, carimbo(210)).documento;
  const comDescartada = salvarProposta(descartada, JAN, { ...PROPOSTA }, 'carla', AGORA, carimbo(220, 'cel-carla'));
  const semProposta = salvarProposta({ ...trocado, propostas: {}, aceites: {} }, JAN, { ...PROPOSTA }, 'carla', AGORA, carimbo(220, 'cel-carla'));
  assert.deepEqual(comDescartada.propostas[JAN].dias, PROPOSTA);
  assert.deepEqual(semProposta.propostas[JAN].dias, PROPOSTA);
  assert.deepEqual(situacaoDaProposta(comDescartada, JAN, AGORA).faltam, ['ana', 'bruno'], 'desfazer a troca espera quem trocou');
});

test('propostas: substituir o mês depois de uma proposta efetiva e de uma troca grava os dias recebidos, e quem trocou aceita de novo (S2)', () => {
  // Controles: com a fusão de volta, a proposta efetiva faria o 13 e o 14/01 seguirem a troca; sem o aceite perder a
  // validade, os aceites à proposta efetiva valeriam para esta, e efetivar desfaria a troca sem o Bruno ver.
  const trocado = comTroca(efetivarPropostas(pronta(), AGORA, carimbo(300)), '2027-01-13', '2027-01-14', 400);
  const comEfetiva = salvarProposta(trocado, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(500, 'cel-ana'));
  const semProposta = salvarProposta({ ...trocado, propostas: {}, aceites: {} }, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(500, 'cel-ana'));
  assert.deepEqual(comEfetiva.propostas[JAN].dias, PROPOSTA);
  assert.deepEqual(semProposta.propostas[JAN].dias, PROPOSTA);
  const situacao = situacaoDaProposta(comEfetiva, JAN, AGORA);
  // A efetivação mexeu no 04/01 do Bruno, e a troca no 13 e no 14/01; nos dias da Carla, nada mexeu desde o aceite dela.
  assert.deepEqual([situacao.aceitaram, situacao.faltam], [['ana', 'carla'], ['bruno']]);
  assert.equal(efetivarPropostas(comEfetiva, AGORA, carimbo(600)), comEfetiva, 'a troca fica até o Bruno aceitar');
});

test('propostas: substituir o mês duas vezes com os dias de antes de uma troca não a desfaz sem o aceite de quem trocou (S5)', () => {
  // A tela de antes da troca manda o mesmo mês duas vezes (ataque3). Controles: sem comparar com a versão gravada, a
  // segunda gravação carimbaria a proposta de novo; sem o aceite perder a validade, o aceite que o Bruno deu antes da
  // troca voltaria a valer e efetivar desfaria a troca.
  const trocado = comTroca(pronta(), '2027-01-13', '2027-01-14', 200);
  const um = salvarProposta(trocado, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(210, 'cel-ana'));
  const dois = salvarProposta(um, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(211, 'cel-ana'));
  assert.equal(dois, um, 'a segunda gravação dos mesmos dias não muda nada');
  assert.deepEqual(um.propostas[JAN].dias, PROPOSTA, 'quem substitui o mês assume o mês inteiro');
  const situacao = situacaoDaProposta(um, JAN, AGORA);
  assert.deepEqual([situacao.desatualizada, situacao.faltam], [false, ['bruno']]);
  assert.equal(efetivarPropostas(um, AGORA, carimbo(300)), um, 'a troca fica até o Bruno aceitar');
  // Visto e aceito pelo Bruno, desfazer a troca passa a ser a escala de todos.
  const aceito = aceitarProposta(um, JAN, 'bruno', AGORA, carimbo(301, 'cel-bruno'), diasDe(PROPOSTA, 'bruno')).documento;
  assert.deepEqual(treze(efetivarPropostas(aceito, AGORA, carimbo(302))), ['ana', 'bruno']);
});

test('propostas: o aceite de antes de um dia mudar de mãos na escala aceita não vale para quem ganhou nem para quem perdeu o dia', () => {
  // Controles: sem olhar os dias que a pessoa tem na escala aceita, o aceite velho da Carla, que ganhou o 08/01,
  // continuaria valendo; sem olhar os dias que ela aceitou, o do Bruno, que o passou, também.
  const doc = pronta();
  // O Bruno passa o 08/01 à Carla (um pedido aceito), e a Ana substitui o mês pela proposta de antes.
  const passado = { ...doc, dias: { ...doc.dias, '2027-01-08': { p: 'carla', t: 200, por: 'cel-carla' } } };
  const substituido = salvarProposta(passado, JAN, { ...PROPOSTA }, 'ana', AGORA, carimbo(210, 'cel-ana'));
  const situacao = situacaoDaProposta(substituido, JAN, AGORA);
  assert.deepEqual([situacao.desatualizada, situacao.aceitaram, situacao.faltam], [false, ['ana'], ['bruno', 'carla']]);
  // O aceite feito depois da mudança vale.
  let aceito = substituido;
  for (const pessoa of ['bruno', 'carla']) aceito = aceitarProposta(aceito, JAN, pessoa, AGORA, carimbo(220)).documento;
  assert.equal(situacaoDaProposta(aceito, JAN, AGORA).pronta, true);
});

test('propostas: um dia mudado com o mesmo carimbo do aceite, por outro aparelho, também tira a validade do aceite', () => {
  // Um empate de carimbo só acontece entre aparelhos: não dá para saber se quem aceitou
  // viu a mudança, e vale a escolha que só pede mais aceites. Quem aceita de novo carimba
  // acima do empate, então a proposta não fica presa.
  // Controle: com `>` no lugar de `>=`, o aceite do Bruno (t 101) continuaria valendo.
  const doc = pronta();
  const empate = { ...doc, dias: { ...doc.dias, '2027-01-08': { p: 'carla', t: 101, por: 'cel-outro' } } };
  assert.ok(situacaoDaProposta(empate, JAN, AGORA).faltam.includes('bruno'), 'o Bruno volta a faltar');
  const deNovo = aceitarProposta(empate, JAN, 'bruno', AGORA, carimbo(130, 'cel-bruno')).documento;
  assert.ok(!situacaoDaProposta(deNovo, JAN, AGORA).faltam.includes('bruno'), 'e o aceite novo vale');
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

test('propostas: aceitar confere os dias que a pessoa viu: se a proposta mudou desde então, nada é gravado', () => {
  // ataque5, item 2: o Bruno abre a proposta com 10 dias; a Ana grava uma versão que passa o 08 e o 11/01 dele à
  // Carla, ela chega por sincronia, e ele toca em Aceitar. Controle: sem conferir os dias vistos, o aceite gravaria os
  // 8 dias que a tela nunca mostrou.
  const v1 = comProposta();
  const vistos = diasDe(v1.propostas[JAN].dias, 'bruno');
  const nova = { ...PROPOSTA, '2027-01-08': 'carla', '2027-01-11': 'carla' };
  const v2 = congelar(salvarProposta(v1, JAN, nova, 'ana', AGORA, carimbo(150, 'cel-ana')));
  const atuais = diasDe(v2.propostas[JAN].dias, 'bruno');
  assert.deepEqual([vistos.length, atuais.length], [10, 8], 'o arnês: a versão nova tirou dois dias do Bruno');
  assert.deepEqual(aceitarProposta(v2, JAN, 'bruno', AGORA, carimbo(160, 'cel-bruno'), vistos), { documento: v2, motivo: 'mudou' });
  assert.equal(aceitarProposta(v2, JAN, 'bruno', AGORA, carimbo(160), vistos).documento, v2, 'o mesmo documento');
  // Com os dias da versão atual, em qualquer ordem, o aceite vale; sem os dias vistos, vale como antes.
  for (const [rotulo, dias] of [['os dias atuais', atuais], ['em outra ordem', [...atuais].reverse()], ['sem os dias vistos', undefined]]) {
    const { documento, motivo } = aceitarProposta(v2, JAN, 'bruno', AGORA, carimbo(160, 'cel-bruno'), dias);
    assert.equal(motivo, null, rotulo);
    assert.deepEqual(documento.aceites['2027-01/bruno'], { dias: atuais, t: 160, por: 'cel-bruno' }, rotulo);
  }
  // Uma lista que não é de dias não confere com nada, e quem já aceitou a versão atual também é avisado.
  for (const ruim of [null, '2027-01-02', [...atuais, '2027-02-30'], [...atuais, undefined]]) {
    assert.equal(aceitarProposta(v2, JAN, 'bruno', AGORA, carimbo(160), ruim).motivo, 'mudou', String(ruim));
  }
  const jaAceitou = aceitarProposta(v2, JAN, 'bruno', AGORA, carimbo(160), atuais).documento;
  assert.deepEqual(aceitarProposta(jaAceitou, JAN, 'bruno', AGORA, carimbo(161), vistos), { documento: jaAceitou, motivo: 'mudou' });
});

test('propostas: editar ou substituir o mês com o dia do Bruno mudado zera só o aceite do Bruno', () => {
  // Controle: com o aceite preso à versão inteira (vale se for mais novo que a proposta), o da Carla também cairia.
  const doc = pronta();
  assert.equal(situacaoDaProposta(doc, JAN, AGORA).pronta, true, 'antes da edição, todos aceitaram');
  // A Ana fica com o 08/01, que era do Bruno: editando o dia, ou gravando o mês inteiro com ele mudado.
  const editado = editarDiaDaProposta(doc, JAN, '2027-01-08', 'ana', 'ana', AGORA, carimbo(103, 'cel-ana')).documento;
  const substituido = salvarProposta(doc, JAN, { ...PROPOSTA, '2027-01-08': 'ana' }, 'ana', AGORA, carimbo(103, 'cel-ana'));
  for (const [rotulo, novo] of [['editado', editado], ['substituído', substituido]]) {
    assert.deepEqual(novo.propostas[JAN].dias, { ...PROPOSTA, '2027-01-08': 'ana' }, rotulo);
    const situacao = situacaoDaProposta(novo, JAN, AGORA);
    assert.deepEqual([situacao.aceitaram, situacao.faltam, situacao.pronta], [['ana', 'carla'], ['bruno'], false], rotulo);
    assert.equal(novo.aceites['2027-01/carla'], doc.aceites['2027-01/carla'], `${rotulo}: o aceite da Carla não foi regravado`);
    assert.equal(novo.aceites['2027-01/bruno'], doc.aceites['2027-01/bruno'], `${rotulo}: nem o do Bruno, que só deixou de valer`);
  }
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
  // Controle: sem a base (desatualizada sempre falsa), efetivar devolveria o 13/01 à Ana e o 14/01 ao Bruno depois
  // que os dois aceitassem de novo.
  const doc = pronta();
  assert.notEqual(efetivarPropostas(doc, AGORA, carimbo(300)), doc, 'sem a troca, a proposta estava pronta');
  const trocado = comTroca(doc, '2027-01-13', '2027-01-14', 200);
  const situacao = situacaoDaProposta(trocado, JAN, AGORA);
  assert.equal(situacao.desatualizada, true);
  assert.deepEqual(situacao.faltam, ['ana', 'bruno'], 'o aceite de quem trocou é de antes da troca');
  assert.equal(situacao.pronta, false);
  assert.equal(efetivarPropostas(trocado, AGORA, carimbo(300)), trocado, 'nada muda: a troca fica');
  let aceito = trocado;
  for (const pessoa of ['ana', 'bruno']) aceito = aceitarProposta(aceito, JAN, pessoa, AGORA, carimbo(210)).documento;
  assert.equal(situacaoDaProposta(aceito, JAN, AGORA).faltam.length, 0, 'o arnês: os dois aceitaram de novo');
  assert.equal(efetivarPropostas(aceito, AGORA, carimbo(300)), aceito, 'desatualizada, a proposta não vira escala');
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

test('propostas: refazer dá à sugestão o dia de quem ficou ausente e os de quem saiu, e deixa os outros dias como estão', () => {
  // O Bruno sai do revezamento (só o cadastro, sem esvaziar os dias dele) e a Carla fica ausente em 06/01. Os dias da
  // proposta que eles não podem ter ficam livres, e a sugestão justa os preenche, com os outros dias fixos: o 06/01,
  // só a Ana pode ter. Controle: com a regra velha, os dias do Bruno ficam sem ninguém; sem as substituições, o 06/01
  // fica com a Carla, ausente, e os dias do Bruno com ele.
  const doc = comProposta();
  const mudado = {
    ...doc,
    pessoas: { ...doc.pessoas, bruno: { ...doc.pessoas.bruno, removida: true, t: 200 } },
    ausencias: { 'ferias-carla': ausencia('carla', '2027-01-06', '2027-01-06', 'ferias', 200) },
  };
  const { dias, choques, substituicoes } = rebasearProposta(mudado, JAN, AGORA);
  const livres = ['2027-01-06', ...diasDe(PROPOSTA, 'bruno')].sort();
  const fixos = Object.fromEntries(Object.entries(PROPOSTA).filter(([dia]) => !livres.includes(dia)));
  assert.deepEqual(dias, sugerirEscala(mudado, JAN, AGORA, fixos).dias, 'os livres pela sugestão, os outros fixos');
  assert.equal(dias['2027-01-06'], 'ana', 'o 06/01 só a Ana pode ter');
  assert.ok(diasDe(PROPOSTA, 'bruno').every((dia) => ['ana', 'carla'].includes(dias[dia])), 'nenhum dia do Bruno fica sem ninguém');
  assert.deepEqual(choques, []);
  assert.deepEqual(substituicoes, livres.map((dia) => ({
    dia, de: PROPOSTA[dia], para: dias[dia], motivo: dia === '2027-01-06' ? 'ausente' : 'fora-do-revezamento',
  })));
  const salvo = salvarProposta(mudado, JAN, dias, 'ana', AGORA, carimbo(201));
  assert.deepEqual(situacaoDaProposta(salvo, JAN, AGORA).conflitos, [], 'salvar o que foi refeito tira os conflitos');
});

test('propostas: H10, refazer dá os dias da Ana, que marcou férias depois da proposta, a quem está mais atrás no saldo, e não à próxima da ordem', () => {
  // Dezembro aceito com quatro dias da Carla dados ao Bruno (18, 21, 24 e 27/12): em janeiro, o Bruno, o próximo da
  // ordem depois da Ana, está quase 4 dias à frente, e a Carla quase 4 atrás (em sextos: Ana −1, Bruno +23,
  // Carla −22). A Ana marca férias de 04 a 07/01 depois da proposta; os dias dela ali, 05/01 (trocado com o Bruno na
  // proposta) e 07/01, são avulsos entre um dia da Carla e um do Bruno: a penalidade de dias seguidos pesa igual para
  // os dois, e decide o saldo.
  // Controle negativo: a regra velha (a próxima disponível da ordem) dá os dois dias ao Bruno.
  const dezembro = { ...ACEITA_DEZ, '2026-12-18': 'bruno', '2026-12-21': 'bruno', '2026-12-24': 'bruno', '2026-12-27': 'bruno' };
  const doc = salvarProposta({ ...base(), dias: registros({ ...dezembro, ...ACEITA_JAN }) }, JAN, PROPOSTA, 'ana', AGORA, carimbo(100, 'cel-ana'));
  const mudado = { ...doc, ausencias: { 'ferias-ana': ausencia('ana', '2027-01-04', '2027-01-07', 'ferias', 200) } };
  assert.deepEqual(saldos(mudado, JAN).total, { ana: -1, bruno: 23, carla: -22 }, 'a Carla atrás, e o Bruno, o próximo da ordem, à frente');
  const refeita = rebasearProposta(mudado, JAN, AGORA);
  assert.deepEqual(refeita.substituicoes, [
    { dia: '2027-01-05', de: 'ana', para: 'carla', motivo: 'ausente' },
    { dia: '2027-01-07', de: 'ana', para: 'carla', motivo: 'ausente' },
  ]);
  assert.deepEqual(refeita.dias, { ...PROPOSTA, '2027-01-05': 'carla', '2027-01-07': 'carla' }, 'o resto do mês fica como estava');
  const salvo = salvarProposta(mudado, JAN, refeita.dias, 'ana', AGORA, carimbo(201));
  assert.deepEqual(situacaoDaProposta(salvo, JAN, AGORA).conflitos, []);
});

test('propostas: H10, refazer dá à sugestão os dias de quem saiu do revezamento, inclusive os que a saída esvaziou na escala', () => {
  // O Bruno sai do revezamento depois da proposta, e tirarDoRevezamento esvazia os dias dele na escala aceita. Esse
  // vazio é da saída, e não de uma escolha: na fusão, a escala conta como não mudada nesses dias. Assim:
  //   - os dias que a proposta mantinha com o Bruno ficam com ele na fusão, que não pode, e vão para a sugestão;
  //   - o 04/01, que a proposta tinha dado ao Bruno (a escala o tinha com a Ana, e não mudou), também;
  //   - o 05/01, que a proposta tinha tirado do Bruno e dado à Ana, fica com ela, sem choque.
  // Controle negativo: sem a regra, os dias esvaziados entram fixos sem ninguém e o 05/01 vira choque, sem ninguém;
  // com a regra velha da ordem, todos os dias do Bruno ficam sem ninguém.
  const { documento: saiu } = tirarDoRevezamento(comProposta(), 'bruno', AGORA, carimbo(200));
  assert.equal(aceitaDe(saiu, ['2027-01-02'])['2027-01-02'], null, 'a saída esvaziou o 02/01 do Bruno na escala aceita');
  const refeita = rebasearProposta(saiu, JAN, AGORA);
  const livres = diasDe(PROPOSTA, 'bruno');
  const fixos = Object.fromEntries(Object.entries(PROPOSTA).filter(([dia]) => !livres.includes(dia)));
  assert.deepEqual(refeita.dias, sugerirEscala(saiu, JAN, AGORA, fixos).dias, 'os dias do Bruno pela sugestão, os outros fixos');
  assert.ok(livres.every((dia) => ['ana', 'carla'].includes(refeita.dias[dia])), 'nenhum dia do Bruno fica sem ninguém');
  assert.equal(refeita.dias['2027-01-05'], 'ana', 'o 05/01 fica com a Ana, como a proposta o tinha dado');
  assert.deepEqual(refeita.choques, [], 'o vazio da saída não é mudança da escala: nenhum choque');
  assert.deepEqual(refeita.substituicoes, livres.map((dia) => ({ dia, de: 'bruno', para: refeita.dias[dia], motivo: 'fora-do-revezamento' })));
  const salvo = salvarProposta(saiu, JAN, refeita.dias, 'ana', AGORA, carimbo(201));
  assert.deepEqual(situacaoDaProposta(salvo, JAN, AGORA).conflitos, []);
});

test('propostas: refazer mantém fixo o dia que a escala aceita esvaziou sem ninguém ter saído do revezamento', () => {
  // A Carla continua no revezamento, e o 06/01 dela fica sem ninguém na escala aceita depois da proposta: uma decisão,
  // e não a saída. A fusão leva a mudança, e o dia entra fixo sem ninguém, sem ir para a sugestão.
  // Controle negativo: contar como não mudado todo dia que a escala esvaziou devolve o 06/01 à Carla.
  const doc = comProposta();
  const mudado = { ...doc, dias: { ...doc.dias, '2027-01-06': { p: null, t: 200, por: 'cel-decisao' } } };
  const refeita = rebasearProposta(mudado, JAN, AGORA);
  assert.deepEqual(refeita, { dias: { ...PROPOSTA, '2027-01-06': null }, choques: [], substituicoes: [] });
});

test('propostas: salvar o que foi refeito resolve numa vez só, mesmo quando a substituta é quem a proposta já tinha', () => {
  // Controle: com a fusão de três vias de volta em salvarProposta, o 03/01, igual ao da versão gravada, voltaria ao
  // Bruno, ausente, e a proposta continuaria em conflito até um segundo "Refazer".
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

test('propostas: o que a tela mostra depois de refazer, com mais uma edição, é o que fica gravado (S3)', () => {
  // O Bruno ganha da Carla o 03/01 numa troca e marca férias nesse dia; refazer passa o 03/01 à Carla, que a proposta
  // já tinha nele. Controle: com a fusão do dia não mexido de volta, a edição do 20/01 tiraria a gravação da exceção
  // da versão refeita, e o 03/01 voltaria ao Bruno, ausente.
  const trocado = comTroca(comProposta(), '2027-01-02', '2027-01-03', 200);
  const mudado = { ...trocado, ausencias: { 'ferias-bruno': ausencia('bruno', '2027-01-03', '2027-01-03', 'ferias', 201) } };
  const refeita = rebasearProposta(mudado, JAN, AGORA);
  const naTela = { ...refeita.dias, '2027-01-20': 'carla' };
  const confere = (doc, rotulo) => {
    assert.deepEqual(doc.propostas[JAN].dias, naTela, rotulo);
    assert.deepEqual(situacaoDaProposta(doc, JAN, AGORA).conflitos, [], `${rotulo}: sem conflito`);
  };
  // Refazer e editar o 20/01 numa gravação só, ou refazer, gravar e editar o dia: o gravado é o que a tela mostra.
  confere(salvarProposta(mudado, JAN, naTela, 'ana', AGORA, carimbo(202)), 'de uma vez');
  const refeitoSalvo = salvarProposta(mudado, JAN, refeita.dias, 'ana', AGORA, carimbo(202));
  confere(editarDiaDaProposta(refeitoSalvo, JAN, '2027-01-20', 'carla', 'ana', AGORA, carimbo(203)).documento, 'refeito e editado');
});

test('propostas: depois de refazer, quem põe de volta num dia trocado o valor de antes tem a escolha gravada (S4)', () => {
  // Controles: com a fusão de volta, o 13 e o 14/01 iguais aos da versão gravada seriam tomados por "não mexidos" e
  // seguiriam a troca, calando a escolha; sem o aceite perder a validade, o aceite que o Bruno deu antes da troca
  // valeria para a versão que a desfaz.
  const trocado = comTroca(pronta(), '2027-01-13', '2027-01-14', 200);
  const refeita = rebasearProposta(trocado, JAN, AGORA);
  assert.deepEqual([refeita.dias['2027-01-13'], refeita.dias['2027-01-14']], ['bruno', 'ana'], 'refazer leva a troca');
  const escolha = { ...refeita.dias, '2027-01-13': 'ana', '2027-01-14': 'bruno' };
  const confere = (doc, rotulo) => {
    assert.deepEqual(doc.propostas[JAN].dias, escolha, rotulo);
    assert.deepEqual(situacaoDaProposta(doc, JAN, AGORA).faltam, ['bruno'], `${rotulo}: desfazer a troca espera o Bruno`);
  };
  confere(salvarProposta(trocado, JAN, escolha, 'ana', AGORA, carimbo(210)), 'de uma vez');
  let diaADia = salvarProposta(trocado, JAN, refeita.dias, 'ana', AGORA, carimbo(210));
  diaADia = editarDiaDaProposta(diaADia, JAN, '2027-01-13', 'ana', 'ana', AGORA, carimbo(211)).documento;
  diaADia = editarDiaDaProposta(diaADia, JAN, '2027-01-14', 'bruno', 'ana', AGORA, carimbo(212)).documento;
  confere(diaADia, 'dia a dia');
});

// --- editarDiaDaProposta ---

test('propostas: editar um dia grava só esse dia sobre a versão gravada, com o autor e o aceite dele', () => {
  // Controle: sem gravar o aceite de quem edita, a Carla ficaria em `faltam`.
  const doc = congelar(comProposta());
  const { documento, motivo } = editarDiaDaProposta(doc, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(200, 'cel-carla'));
  assert.equal(motivo, null);
  assert.deepEqual(documento.propostas, {
    [JAN]: { autor: 'carla', dias: { ...PROPOSTA, '2027-01-20': 'carla' }, base: ACEITA_JAN, estado: 'pendente', t: 200, por: 'cel-carla' },
  });
  assert.deepEqual(documento.aceites, {
    '2027-01/ana': doc.aceites['2027-01/ana'],
    '2027-01/carla': { dias: [...diasDe(PROPOSTA, 'carla'), '2027-01-20'].sort(), t: 200, por: 'cel-carla' },
  });
  assert.equal(documento.aceites['2027-01/ana'], doc.aceites['2027-01/ana'], 'o aceite da Ana, que não teve dia mudado, não é regravado');
  for (const parte of ['pessoas', 'dias', 'ajustes', 'pedidos', 'ausencias']) assert.equal(documento[parte], doc[parte], `${parte} não muda`);
  const situacao = situacaoDaProposta(documento, JAN, AGORA);
  assert.deepEqual([situacao.aceitaram, situacao.faltam], [['ana', 'carla'], ['bruno']]);
  assert.deepEqual(normalizarDocumento(documento), documento, 'a versão editada atravessa a normalização');
  // O dia vazio vale: ninguém sempre pode.
  const vazio = editarDiaDaProposta(doc, JAN, '2027-01-20', null, 'ana', AGORA, carimbo(201));
  assert.equal(vazio.motivo, null);
  assert.equal(vazio.documento.propostas[JAN].dias['2027-01-20'], null);
});

test('propostas: editar com o valor que o dia já tem, como no toque duplo, devolve o mesmo documento', () => {
  // Controle: sem comparar com o valor gravado, o segundo toque carimbaria a proposta e o aceite de novo.
  const doc = comProposta();
  const um = editarDiaDaProposta(doc, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(200)).documento;
  assert.deepEqual(editarDiaDaProposta(um, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(201)), { documento: um, motivo: null });
  assert.equal(editarDiaDaProposta(um, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(201)).documento, um);
  assert.equal(editarDiaDaProposta(doc, JAN, '2027-01-01', 'ana', 'bruno', AGORA, carimbo(202)).documento, doc, 'o 01/01 já era da Ana');
});

test('propostas: editar recusa mês ou dia inválido, autor de fora, mês sem proposta pendente, dia encerrado e pessoa que não pode', () => {
  // Controle de cada caso: tirar a conferência dele faz a edição gravar.
  const doc = congelar(comProposta());
  const comFerias = congelar({ ...comProposta(), ausencias: { ferias: ausencia('bruno', '2027-01-10', '2027-01-12', 'ferias') } });
  const dezembro = congelar(salvarProposta(base(), DEZ, rodizio(DEZEMBRO, 1), 'ana', AGORA, carimbo(100)));
  const descartada = congelar(descartarProposta(comProposta(), JAN, carimbo(200)).documento);
  const efetiva = congelar(efetivarPropostas(pronta(), AGORA, carimbo(300)));
  const semPendente = 'Janeiro de 2027 não tem proposta esperando aceite.';
  const casos = [
    ['mês que não existe', doc, '2027-13', '2027-01-20', 'carla', 'carla', 'Escolha um mês do calendário.'],
    ['mês herdado de Object.prototype', doc, 'constructor', '2027-01-20', 'carla', 'carla', 'Escolha um mês do calendário.'],
    ['dia que não existe', doc, JAN, '2027-01-32', 'carla', 'carla', 'Escolha um dia de janeiro de 2027.'],
    ['dia de outro mês', doc, JAN, '2027-02-01', 'carla', 'carla', 'Escolha um dia de janeiro de 2027.'],
    ['dia herdado de Object.prototype', doc, JAN, '__proto__', 'carla', 'carla', 'Escolha um dia de janeiro de 2027.'],
    ['autor que não é do documento', doc, JAN, '2027-01-20', 'carla', 'zeca', 'Escolha quem usa este aparelho.'],
    ['autor herdado de Object.prototype', doc, JAN, '2027-01-20', 'carla', 'constructor', 'Escolha quem usa este aparelho.'],
    ['mês sem proposta', doc, '2027-02', '2027-02-01', 'carla', 'carla', 'Fevereiro de 2027 não tem proposta esperando aceite.'],
    ['proposta descartada', descartada, JAN, '2027-01-20', 'carla', 'carla', semPendente],
    ['proposta efetiva', efetiva, JAN, '2027-01-20', 'carla', 'carla', semPendente],
    ['dia encerrado', dezembro, DEZ, '2026-12-01', 'carla', 'carla', 'Ter, 1 de dez já passou.'],
    // O fato sobre a outra pessoa leva o que fazer; o próprio ausente que se põe no dia lê na 2ª pessoa, com o conserto dele.
    ['pessoa ausente', comFerias, JAN, '2027-01-11', 'bruno', 'ana', 'Bruno está de férias em seg, 11 de jan. Escolha outra pessoa para este dia.'],
    ['o próprio ausente', comFerias, JAN, '2027-01-11', 'bruno', 'bruno',
      'Você está de férias em seg, 11 de jan. Cancele a ausência ou escolha outra pessoa para este dia.'],
    ['pessoa fora do revezamento', doc, JAN, '2027-01-20', 'velho', 'ana', 'Velho não está no revezamento. Escolha outra pessoa para este dia.'],
    ['o próprio fora do revezamento', doc, JAN, '2027-01-20', 'velho', 'velho', 'Você não está no revezamento. Escolha outra pessoa para este dia.'],
    ['pessoa que não é do documento', doc, JAN, '2027-01-20', 'zeca', 'ana', 'Essa pessoa não está no revezamento. Escolha outra pessoa para este dia.'],
  ];
  for (const [rotulo, documento, mes, dia, pessoa, autor, esperado] of casos) {
    const resultado = editarDiaDaProposta(documento, mes, dia, pessoa, autor, AGORA, carimbo(400));
    assert.equal(resultado.motivo, esperado, rotulo);
    assert.equal(resultado.documento, documento, `${rotulo}: nada é gravado`);
  }
});

test('propostas: a tela de antes de uma troca não a desfaz editando a proposta desatualizada (S5)', () => {
  // A tela abriu antes da troca e, no toque duplo, manda duas vezes o mesmo dia; depois a Ana e o Bruno aceitam os
  // dias que a tela mostra. Controle: editando sem conferir se a proposta está desatualizada, a edição grava a base de
  // agora com os dias de antes da troca, a proposta parece em dia, e efetivar devolve o 13/01 à Ana.
  const trocado = congelar(comTroca(pronta(), '2027-01-13', '2027-01-14', 200));
  let doc = trocado;
  const motivos = [];
  for (const t of [210, 211]) {
    const resultado = editarDiaDaProposta(doc, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(t, 'cel-carla'));
    motivos.push(resultado.motivo);
    doc = resultado.documento;
  }
  for (const pessoa of ['ana', 'bruno']) {
    doc = aceitarProposta(doc, JAN, pessoa, AGORA, carimbo(220), diasDe(doc.propostas[JAN].dias, pessoa)).documento;
  }
  assert.deepEqual(treze(efetivarPropostas(doc, AGORA, carimbo(300))), ['bruno', 'ana'], 'a troca continua');
  const recusa = 'A escala de janeiro de 2027 mudou depois desta proposta. Refaça a proposta antes de editar.';
  assert.deepEqual(motivos, [recusa, recusa]);
  assert.deepEqual(doc.propostas, trocado.propostas, 'nenhuma das duas edições foi gravada');
  assert.equal(situacaoDaProposta(doc, JAN, AGORA).desatualizada, true);
});

test('propostas: refazer leva a troca para a proposta, e daí em diante a edição vale e a troca sobrevive à efetivação', () => {
  // Controle: refazendo sem a fusão de três vias (os dias da proposta como estavam), a efetivação desfaria a troca.
  const trocado = comTroca(pronta(), '2027-01-13', '2027-01-14', 200);
  let doc = salvarProposta(trocado, JAN, rebasearProposta(trocado, JAN, AGORA).dias, 'carla', AGORA, carimbo(210, 'cel-carla'));
  doc = editarDiaDaProposta(doc, JAN, '2027-01-20', 'carla', 'carla', AGORA, carimbo(211, 'cel-carla')).documento;
  assert.deepEqual(doc.propostas[JAN].dias, { ...PROPOSTA, '2027-01-13': 'bruno', '2027-01-14': 'ana', '2027-01-20': 'carla' });
  const situacao = situacaoDaProposta(doc, JAN, AGORA);
  assert.deepEqual([situacao.desatualizada, situacao.faltam], [false, ['ana', 'bruno']], 'a troca mudou os dias da Ana e do Bruno');
  for (const pessoa of situacao.faltam) doc = aceitarProposta(doc, JAN, pessoa, AGORA, carimbo(212)).documento;
  const efetivado = efetivarPropostas(doc, AGORA, carimbo(300));
  assert.equal(efetivado.propostas[JAN].estado, 'efetiva');
  assert.deepEqual(treze(efetivado), ['bruno', 'ana'], 'a troca continua');
  assert.equal(efetivado.dias['2027-01-20'].p, 'carla', 'e a edição da Carla vale');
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
    assert.equal(validarDiaDaProposta(doc, '2027-01-11', estranho, estranho), 'Essa pessoa não está no revezamento.', `${estranho} lendo a própria frase`);
  }
  // Quem lê a frase sobre si mesmo lê na 2ª pessoa; a frase sobre outra pessoa continua na 3ª.
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'bruno', 'bruno'), 'Você está de férias em seg, 11 de jan.');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'carla', 'carla'), 'Você está indisponível em seg, 11 de jan.');
  assert.equal(validarDiaDaProposta(doc, '2027-01-11', 'bruno', 'ana'), 'Bruno está de férias em seg, 11 de jan.');
  assert.throws(() => validarDiaDaProposta(doc, '2027-02-30', 'ana'), TypeError);
});

// --- o mês que vem de fora ---

test('propostas: o mês "constructor" ou inválido vindo de fora é recusado', () => {
  // Controle: sem a conferência do mês, aceitar e descartar respondem 'sem-proposta', e a situação, estado null.
  const doc = pronta();
  // ['2027-01'] vira o texto "2027-01": só o typeof de datas.ehMes o recusa.
  const ruins = [
    'constructor', '__proto__', 'toString', 'hasOwnProperty', '2027-13', '2027-00', '2027-1', '27-01', '2027-01-01',
    ' 2027-01', 'janeiro', '', null, undefined, 202701, ['2027-01'],
  ];
  for (const mes of ruins) {
    const nome = JSON.stringify(mes) ?? String(mes);
    assert.throws(() => envolvidos(doc, mes), TypeError, `envolvidos ${nome}`);
    assert.throws(() => situacaoDaProposta(doc, mes, AGORA), TypeError, `situação ${nome}`);
    assert.throws(() => rebasearProposta(doc, mes, AGORA), TypeError, `refazer ${nome}`);
    assert.throws(() => salvarProposta(doc, mes, PROPOSTA, 'ana', AGORA, carimbo(400)), TypeError, `salvar ${nome}`);
    for (const [acao, decidir, esperado] of [
      ['aceitar', () => aceitarProposta(doc, mes, 'ana', AGORA, carimbo(400)), 'mes-invalido'],
      ['aceitar com os dias vistos', () => aceitarProposta(doc, mes, 'ana', AGORA, carimbo(400), []), 'mes-invalido'],
      ['descartar', () => descartarProposta(doc, mes, carimbo(400)), 'mes-invalido'],
      ['editar', () => editarDiaDaProposta(doc, mes, '2027-01-20', 'carla', 'ana', AGORA, carimbo(400)), 'Escolha um mês do calendário.'],
    ]) {
      const resultado = decidir();
      assert.equal(resultado.motivo, esperado, `${acao} ${nome}`);
      assert.equal(resultado.documento, doc, `${acao} ${nome}: nada muda`);
    }
  }
});

// ---------------------------------------------------------------- Outras equipes (formato 8)

const PREDIAL = 'angelo/sobreavisado-dados/predial.json';
const FROTA = 'angelo/sobreavisado-dados/frota.json';

/** A escala de outra equipe como as telas a passam, com o Bruno (o mesmo id) nos dias dados. */
const predialCom = (dias) => ({ equipe: PREDIAL, nome: 'Predial', documento: { ...base(), dias: registros(dias), propostas: {} } });

// Controle negativo: conferir também os dias da pessoa que a efetivação não grava (o dia que já era dela).
test('propostas: o aceite recusa o dia que passa a ser da pessoa e cruza com o plantão dela em outra equipe', () => {
  const documento = comProposta();
  const cruzado = aceitarProposta(documento, JAN, 'bruno', AGORA, carimbo(101, 'cel-bruno'), undefined, [predialCom({ '2027-01-04': 'bruno' })]);
  assert.deepEqual(cruzado, { documento, motivo: 'Você já está de sobreaviso na equipe Predial em seg, 4 de jan.' });
  const jaEraDele = aceitarProposta(documento, JAN, 'bruno', AGORA, carimbo(101, 'cel-bruno'), undefined, [predialCom({ '2027-01-02': 'bruno' })]);
  assert.equal(jaEraDele.motivo, null, 'o dia 2 já era do Bruno na escala aceita: a efetivação não o grava');
  assert.notEqual(jaEraDele.documento, documento);
});

// Controle negativo: efetivarPropostas olhando os vínculos (a efetivação deixaria de ser a mesma em todo aparelho).
test('propostas: a efetivação não olha as outras equipes: com uma marca de equipe que ninguém lê, a pronta vale', () => {
  const documento = { ...pronta(), vinculos: { [`bruno/${FROTA}`]: { nome: 'Frota', pessoa: 'bruno', ativo: true, t: 1, por: 'x' } } };
  const efetiva = efetivarPropostas(documento, AGORA, carimbo(300));
  assert.equal(efetiva.propostas[JAN].estado, 'efetiva');
  assert.equal(efetiva.dias['2027-01-04'].p, 'bruno');
});

// Controle negativo: validarDiaDaProposta sem a conferência de fora (a opção do Bruno fica habilitada).
test('propostas: a folha do dia diz que a pessoa está de plantão em outra equipe, e editar recusa', () => {
  const documento = comProposta();
  const escalas = [predialCom({ '2027-01-10': 'bruno' })];
  assert.equal(validarDiaDaProposta(documento, '2027-01-10', 'bruno', undefined, escalas), 'Bruno já está de sobreaviso na equipe Predial em dom, 10 de jan.');
  assert.equal(validarDiaDaProposta(documento, '2027-01-10', 'bruno', 'bruno', escalas), 'Você já está de sobreaviso na equipe Predial em dom, 10 de jan.');
  assert.equal(validarDiaDaProposta(documento, '2027-01-10', 'bruno'), null, 'sem as escalas de fora, nada muda');
  const editado = editarDiaDaProposta(documento, JAN, '2027-01-10', 'bruno', 'ana', AGORA, carimbo(150), escalas);
  assert.deepEqual(editado, { documento, motivo: 'Bruno já está de sobreaviso na equipe Predial em dom, 10 de jan. Escolha outra pessoa para este dia.' });
});

// Controle negativo: deixar no Refazer, como fixo, o dia de quem está de plantão em outra equipe.
test('propostas: o Refazer substitui o dia de quem está de plantão em outra equipe', () => {
  const documento = comProposta();
  const refeito = rebasearProposta(documento, JAN, AGORA, [predialCom({ '2027-01-04': 'bruno' })]);
  assert.notEqual(refeito.dias['2027-01-04'], 'bruno');
  assert.deepEqual(refeito.substituicoes, [{ dia: '2027-01-04', de: 'bruno', para: refeito.dias['2027-01-04'], motivo: 'outra-equipe', equipe: 'Predial' }]);
  assert.deepEqual(rebasearProposta(documento, JAN, AGORA), rebasearProposta(documento, JAN, AGORA, []), 'sem escalas, o mesmo de antes');
});

// Controle negativo: gravarVersao gravando sempre o aceite do autor (quem refaz ou edita a proposta aceitaria, sem a
// conferência de fora, o dia que outra pessoa lhe deu e que cruza com o plantão dele em outra equipe).
test('propostas: quem grava só conta como tendo aceitado se os dias que passam a ser dele passam na conferência de fora', () => {
  const marcado = (documento) => ({ ...documento, vinculos: { [`bruno/${FROTA}`]: { nome: 'Frota', pessoa: 'bruno', ativo: true, t: 1, por: 'x' } } });
  const salvo = salvarProposta(marcado(base()), JAN, PROPOSTA, 'bruno', AGORA, carimbo(100, 'cel-bruno'));
  assert.equal(salvo.propostas[JAN].estado, 'pendente', 'a proposta é gravada');
  assert.ok(situacaoDaProposta(salvo, JAN, AGORA).faltam.includes('bruno'), 'sem ler a Frota, o 04/01 que passa a ser dele não é aceito');
  const semMarca = salvarProposta(base(), JAN, PROPOSTA, 'bruno', AGORA, carimbo(100, 'cel-bruno'));
  assert.ok(!situacaoDaProposta(semMarca, JAN, AGORA).faltam.includes('bruno'), 'sem marca, quem grava aceita, como antes');
  const lida = salvarProposta(base(), JAN, PROPOSTA, 'bruno', AGORA, carimbo(100, 'cel-bruno'), [predialCom({ '2027-01-04': 'bruno' })]);
  assert.ok(situacaoDaProposta(lida, JAN, AGORA).faltam.includes('bruno'), 'o 04/01 cruza com o plantão dele na Predial');

  // Editar outro dia também não aceita, por ele, o dia que outra pessoa lhe deu e que cruza.
  const editado = editarDiaDaProposta(comProposta(), JAN, '2027-01-10', 'carla', 'bruno', AGORA, carimbo(150, 'cel-bruno'),
    [predialCom({ '2027-01-04': 'bruno' })]);
  assert.equal(editado.motivo, null, 'a edição vale');
  assert.equal(editado.documento.propostas[JAN].dias['2027-01-10'], 'carla');
  assert.ok(situacaoDaProposta(editado.documento, JAN, AGORA).faltam.includes('bruno'));
  const editadoLivre = editarDiaDaProposta(comProposta(), JAN, '2027-01-10', 'carla', 'bruno', AGORA, carimbo(150, 'cel-bruno'),
    [predialCom({ '2027-01-05': 'bruno' })]);
  assert.ok(!situacaoDaProposta(editadoLivre.documento, JAN, AGORA).faltam.includes('bruno'), 'sem cruzamento, quem edita aceita');
});
