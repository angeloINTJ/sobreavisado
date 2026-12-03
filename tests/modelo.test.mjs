/**
 * Testes de app/js/dominio/modelo.js: a semana modelo que preenche a escala,
 * repetindo igual ou girando as pessoas a cada semana.
 *
 * O modelo de referência é o do pedido do dono do projeto: durante a semana
 * cada um fica um dia e o fim de semana fica com uma pessoa só.
 *   seg ana · ter bruno · qua carla · qui ana · sex bruno · sáb carla · dom carla
 * A âncora 2026-12-07 é uma segunda; a semana dela usa o modelo como está.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aplicarModelo, pessoaPeloModelo, previaDoModelo } from '../app/js/dominio/modelo.js';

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
