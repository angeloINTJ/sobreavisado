/**
 * Testes de app/js/dominio/modelo.js: a semana modelo que preenche a escala,
 * repetindo igual ou girando as pessoas a cada semana.
 *
 * O modelo de referência é o do pedido do dono do projeto: durante a semana
 * cada um fica um dia e o fim de semana fica com uma pessoa só.
 *   seg ana · ter bruno · qua carla · qui ana · sex bruno · sáb carla · dom carla
 * A âncora 2026-12-07 é uma segunda; a semana dela usa o modelo como está.
 *
 * No fim, a proposta do mês feita pelo modelo (propostas.js, propostaDoModelo):
 * ela pula quem está ausente e continua o rodízio do mês anterior.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aplicarModelo, pessoaPeloModelo, previaDoModelo } from '../app/js/dominio/modelo.js';
import { ancoraDoModelo, propostaDoModelo } from '../app/js/dominio/propostas.js';

const ORDEM = ['ana', 'bruno', 'carla'];

// Índice 0 = domingo, como Date.getDay().
const MODELO = {
  semana: ['carla', 'ana', 'bruno', 'carla', 'ana', 'bruno', 'carla'],
  girar: true,
  ancora: '2026-12-07',
};

/** As sete pessoas da semana que começa na segunda `segunda`. */
function semanaPeloModelo(modelo, segunda, ordem = ORDEM) {
  const [ano, mes, dia] = segunda.split('-').map(Number);
  return Array.from({ length: 7 }, (_, indice) => {
    const data = new Date(Date.UTC(ano, mes - 1, dia + indice));
    const chave = data.toISOString().slice(0, 10);
    return pessoaPeloModelo(modelo, ordem, chave);
  });
}

test('modelo: a semana da âncora usa o modelo como está', () => {
  assert.deepEqual(semanaPeloModelo(MODELO, '2026-12-07'), ['ana', 'bruno', 'carla', 'ana', 'bruno', 'carla', 'carla']);
});

test('modelo: girando, cada semana passa cada dia para a próxima pessoa da ordem', () => {
  assert.deepEqual(semanaPeloModelo(MODELO, '2026-12-14'), ['bruno', 'carla', 'ana', 'bruno', 'carla', 'ana', 'ana']);
  assert.deepEqual(semanaPeloModelo(MODELO, '2026-12-21'), ['carla', 'ana', 'bruno', 'carla', 'ana', 'bruno', 'bruno']);
  assert.deepEqual(semanaPeloModelo(MODELO, '2026-12-28'), semanaPeloModelo(MODELO, '2026-12-07'), 'três semanas fecham o ciclo');
});

test('modelo: antes da âncora o giro anda para trás', () => {
  assert.deepEqual(semanaPeloModelo(MODELO, '2026-11-30'), ['carla', 'ana', 'bruno', 'carla', 'ana', 'bruno', 'bruno']);
});

test('modelo: repetindo igual, toda semana é a semana modelo', () => {
  const igual = { ...MODELO, girar: false };
  assert.deepEqual(semanaPeloModelo(igual, '2026-12-14'), semanaPeloModelo(igual, '2026-12-07'));
  assert.deepEqual(semanaPeloModelo(igual, '2026-11-30'), semanaPeloModelo(igual, '2026-12-07'));
});

test('modelo: dia sem ninguém no modelo continua sem ninguém, girando ou não', () => {
  const comFolga = { ...MODELO, semana: [null, 'ana', 'bruno', 'carla', 'ana', 'bruno', null] };
  assert.equal(pessoaPeloModelo(comFolga, ORDEM, '2026-12-13'), null);
  assert.equal(pessoaPeloModelo(comFolga, ORDEM, '2026-12-20'), null);
  assert.equal(pessoaPeloModelo({ ...comFolga, girar: false }, ORDEM, '2026-12-12'), null);
});

test('modelo: quem não está na ordem não é escalado', () => {
  const comDavi = { ...MODELO, semana: ['carla', 'davi', 'bruno', 'carla', 'ana', 'bruno', 'carla'] };
  assert.equal(pessoaPeloModelo(comDavi, ORDEM, '2026-12-07'), null);
  assert.equal(pessoaPeloModelo({ ...comDavi, girar: false }, ORDEM, '2026-12-07'), null);
  assert.equal(pessoaPeloModelo(MODELO, [], '2026-12-07'), null, 'ordem vazia não divide por zero');
});

test('modelo: com a semana começando no domingo, o fim de semana se divide ao girar', () => {
  // A âncora (segunda, 07/12) está na semana de domingo 06/12. O sábado 12/12
  // fica nela; o domingo 13/12 já é a semana seguinte e gira uma posição.
  assert.equal(pessoaPeloModelo(MODELO, ORDEM, '2026-12-12', 0), 'carla');
  assert.equal(pessoaPeloModelo(MODELO, ORDEM, '2026-12-13', 0), 'ana');
  // Com a semana começando na segunda (padrão), os dois ficam juntos.
  assert.equal(pessoaPeloModelo(MODELO, ORDEM, '2026-12-13'), 'carla');
});

const C = { t: 100, por: 'eu' };

function documento(dias) {
  return { formato: 1, pessoas: {}, dias, ajustes: null, modelo: null };
}

test('modelo: a prévia lista só os dias que mudam, em ordem', () => {
  const doc = documento({
    '2026-12-06': { p: 'ana', t: 5, por: 'x' },
    '2026-12-08': { p: 'bruno', t: 5, por: 'x' },
    '2026-12-09': { p: 'ana', t: 5, por: 'x' },
  });
  assert.deepEqual(previaDoModelo(doc, MODELO, ORDEM, '2026-12-07', '2026-12-13'), [
    { chave: '2026-12-07', antes: null, depois: 'ana' },
    { chave: '2026-12-09', antes: 'ana', depois: 'carla' },
    { chave: '2026-12-10', antes: null, depois: 'ana' },
    { chave: '2026-12-11', antes: null, depois: 'bruno' },
    { chave: '2026-12-12', antes: null, depois: 'carla' },
    { chave: '2026-12-13', antes: null, depois: 'carla' },
  ]);
  assert.deepEqual(previaDoModelo(doc, MODELO, ORDEM, '2026-12-13', '2026-12-07'), [], 'intervalo invertido não tem dia');
});

test('modelo: aplicar grava só o que muda, com o carimbo, e não toca fora do intervalo', () => {
  const doc = documento({
    '2026-12-06': { p: 'ana', t: 5, por: 'x' },
    '2026-12-08': { p: 'bruno', t: 5, por: 'x' },
    '2026-12-09': { p: 'ana', t: 5, por: 'x' },
  });
  const antes = structuredClone(doc);
  const novo = aplicarModelo(doc, MODELO, ORDEM, '2026-12-07', '2026-12-13', C);

  assert.deepEqual(doc, antes, 'o documento recebido não muda');
  assert.deepEqual(novo.dias['2026-12-06'], { p: 'ana', t: 5, por: 'x' }, 'fora do intervalo');
  assert.deepEqual(novo.dias['2026-12-08'], { p: 'bruno', t: 5, por: 'x' }, 'já era o do modelo: nem o carimbo muda');
  assert.deepEqual(novo.dias['2026-12-09'], { p: 'carla', t: 100, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-07'], { p: 'ana', t: 100, por: 'eu' });
  assert.deepEqual(
    ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((chave) => novo.dias[chave].p),
    ['ana', 'bruno', 'carla', 'ana', 'bruno', 'carla', 'carla'],
  );
  assert.equal(novo.dias['2026-12-14'], undefined);
});

test('modelo: aplicar um dia sem ninguém limpa quem estava, e não cria registro onde não havia', () => {
  const comFolga = { ...MODELO, semana: [null, 'ana', 'bruno', 'carla', 'ana', 'bruno', 'carla'] };
  const doc = documento({ '2026-12-13': { p: 'ana', t: 5, por: 'x' } });
  const novo = aplicarModelo(doc, comFolga, ORDEM, '2026-12-07', '2026-12-20', C);
  assert.deepEqual(novo.dias['2026-12-13'], { p: null, t: 100, por: 'eu' });
  assert.equal(novo.dias['2026-12-20'], undefined, 'domingo vazio no modelo e sem registro: nada a gravar');
});

// --- a proposta do mês feita pelo modelo ---

/** Os 31 dias de janeiro de 2027. 01/01/2027 é uma sexta. */
const JANEIRO = Array.from({ length: 31 }, (_, indice) => `2027-01-${String(indice + 1).padStart(2, '0')}`);

const cadastro = (nome, ordem) => ({ nome, telefone: '', foto: null, ordem, removida: false, t: 1, por: 'x' });
const ausencia = (pessoa, inicio, fim, removida = false) => ({ pessoa, inicio, fim, tipo: 'ferias', removida, t: 1, por: 'x' });

/** Um documento do formato 2 com Ana, Bruno e Carla, sem escala, com o modelo gravado e as ausências dadas. */
function documentoComAusencias(ausencias = {}, modelo = null) {
  return {
    formato: 2, leitura: 1,
    pessoas: { ana: cadastro('Ana', 0), bruno: cadastro('Bruno', 1), carla: cadastro('Carla', 2) },
    dias: {}, ajustes: null, modelo, pedidos: {}, propostas: {}, aceites: {}, ausencias,
  };
}

test('modelo: a proposta do mês pula quem está ausente e mostra a substituição', () => {
  // Controle: sem a substituição, o 12/01 ficaria com o Bruno, de férias.
  const igual = { ...MODELO, girar: false };
  const doc = documentoComAusencias({
    c0: ausencia('carla', '2027-01-06', '2027-01-06'),
    b1: ausencia('bruno', '2027-01-12', '2027-01-15'),
    c1: ausencia('carla', '2027-01-15', '2027-01-15'),
    a2: ausencia('ana', '2027-01-20', '2027-01-20'),
    b2: ausencia('bruno', '2027-01-20', '2027-01-20'),
    c2: ausencia('carla', '2027-01-20', '2027-01-20'),
    cancelada: ausencia('ana', '2027-01-04', '2027-01-04', true),
  });
  const { dias, substituicoes } = propostaDoModelo(doc, igual, ORDEM, '2027-01', 1);

  // O modelo puro: 01/01 é sexta (índice 5 de Date.getDay()), e o dia i (do 0) cai no dia da semana (5 + i) % 7.
  const esperado = Object.fromEntries(JANEIRO.map((dia, indice) => [dia, igual.semana[(5 + indice) % 7]]));
  esperado['2027-01-06'] = 'ana'; // quarta da Carla, ausente; depois dela, na ordem, vem a Ana
  esperado['2027-01-12'] = 'carla'; // terça do Bruno, ausente; depois dele vem a Carla
  esperado['2027-01-15'] = 'ana'; // sexta do Bruno; a Carla também está ausente; sobra a Ana
  esperado['2027-01-20'] = null; // quarta da Carla, com os três ausentes: ninguém
  assert.deepEqual(dias, esperado);
  assert.equal(dias['2027-01-04'], 'ana', 'a ausência cancelada não conta');
  assert.equal(dias['2027-01-13'], 'carla', 'o Bruno ausente não muda um dia que não é dele');
  assert.deepEqual(substituicoes, [
    { dia: '2027-01-06', de: 'carla', para: 'ana', motivo: 'ausente' },
    { dia: '2027-01-12', de: 'bruno', para: 'carla', motivo: 'ausente' },
    { dia: '2027-01-15', de: 'bruno', para: 'ana', motivo: 'ausente' },
    { dia: '2027-01-20', de: 'carla', para: null, motivo: 'ausente' },
  ]);
});

/** O modelo que a proposta de dezembro gravou, com a âncora em 01/12/2026 (a semana de segunda, 30/11). */
const DE_DEZEMBRO = { ...MODELO, ancora: '2026-12-01', t: 5, por: 'x' };

test('modelo: janeiro continua o rodízio de dezembro', () => {
  // Controle: com a âncora recomeçando no dia 1 de cada mês, a semana de 01/01 voltaria ao modelo como está.
  const doc = documentoComAusencias({}, DE_DEZEMBRO);
  const { dias, substituicoes } = propostaDoModelo(doc, { semana: MODELO.semana, girar: true }, ORDEM, '2027-01', 1);

  // A semana de 01/01 começa na segunda 28/12, quatro semanas depois da de 30/11: gira quatro posições. O dia i
  // (do 0) fica (i + 4) dias depois dessa segunda, então na semana 4 + floor((i + 4) / 7).
  const esperado = Object.fromEntries(JANEIRO.map((dia, indice) => {
    const doModelo = MODELO.semana[(5 + indice) % 7];
    const giro = 4 + Math.floor((indice + 4) / 7);
    return [dia, ORDEM[(ORDEM.indexOf(doModelo) + giro) % ORDEM.length]];
  }));
  assert.deepEqual(dias, esperado);
  assert.equal(dias['2027-01-01'], 'carla', 'sexta do Bruno no modelo, quatro posições adiante');
  assert.deepEqual(substituicoes, []);
  assert.equal(ancoraDoModelo(doc, { semana: MODELO.semana, girar: true }, '2027-01'), '2026-12-01');
});

test('modelo: com a semana ou a repetição mudada, o rodízio recomeça na semana do dia 1 do mês', () => {
  // Controle: mantendo sempre a âncora gravada, o modelo novo continuaria o giro do velho.
  const doc = documentoComAusencias({}, DE_DEZEMBRO);
  const outraSemana = ['carla', 'bruno', 'ana', 'carla', 'ana', 'bruno', 'carla'];
  assert.equal(ancoraDoModelo(doc, { semana: outraSemana, girar: true }, '2027-01'), '2027-01-01');
  assert.equal(ancoraDoModelo(doc, { semana: MODELO.semana, girar: false }, '2027-01'), '2027-01-01');
  assert.equal(ancoraDoModelo(documentoComAusencias(), { semana: MODELO.semana, girar: true }, '2027-01'), '2027-01-01',
    'sem modelo gravado');

  const { dias } = propostaDoModelo(doc, { semana: outraSemana, girar: true }, ORDEM, '2027-01', 1);
  // A semana de 01/01 (sexta, sábado, domingo) usa o modelo novo como está; a seguinte gira uma posição.
  assert.deepEqual([dias['2027-01-01'], dias['2027-01-02'], dias['2027-01-03']], [outraSemana[5], outraSemana[6], outraSemana[0]]);
  assert.equal(dias['2027-01-04'], 'carla', 'segunda: o Bruno do modelo, uma posição adiante (Ana, Bruno, Carla)');
});
