/**
 * Testes de app/js/dominio/mesclagem.js: juntar duas cópias da escala.
 *
 * A garantia que importa é que a ordem em que as cópias se encontram não
 * muda o resultado (comutativa, associativa, idempotente): os três celulares
 * sincronizam em qualquer ordem e terminam com a mesma escala. Além dos
 * casos escritos à mão, um gerador com semente fixa sorteia cópias com
 * conflitos e empates e confere as três propriedades.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentoVazio } from '../app/js/dominio/escala.js';
import { canonico, mesclar, mesmoConteudo } from '../app/js/dominio/mesclagem.js';

const pessoa = (nome, t, por, extra = {}) => ({ nome, telefone: '', foto: null, ordem: 0, removida: false, t, por, ...extra });

function doc({ pessoas = {}, dias = {}, ajustes = null, modelo = null } = {}) {
  return { formato: 1, pessoas, dias, ajustes, modelo };
}

test('mesclagem: dias diferentes se somam', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-02': { p: 'bruno', t: 3, por: 'b' } } });
  assert.deepEqual(mesclar(a, b).dias, {
    '2026-12-01': { p: 'ana', t: 5, por: 'a' },
    '2026-12-02': { p: 'bruno', t: 3, por: 'b' },
  });
});

test('mesclagem: no mesmo dia vale o carimbo maior', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'bruno', t: 7, por: 'b' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, 'bruno');
  assert.equal(mesclar(b, a).dias['2026-12-01'].p, 'bruno');
});

test('mesclagem: empate no carimbo desempata pelo aparelho', () => {
  // O aparelho "bbb" vence "aaa" mesmo com o conteúdo "zeca" vindo depois de
  // "ana": o desempate é pelo aparelho, não pelo conteúdo.
  const a = doc({ dias: { '2026-12-01': { p: 'zeca', t: 5, por: 'aaa' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'bbb' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, 'ana');
  assert.equal(mesclar(b, a).dias['2026-12-01'].p, 'ana');
});

test('mesclagem: "ninguém" mais novo vence uma pessoa mais velha', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: null, t: 6, por: 'b' } } });
  assert.equal(mesclar(a, b).dias['2026-12-01'].p, null);
});

test('mesclagem: a remoção de uma pessoa não é desfeita por uma cópia velha', () => {
  const a = doc({ pessoas: { ana: pessoa('Ana', 9, 'a', { removida: true }) } });
  const b = doc({ pessoas: { ana: pessoa('Ana', 5, 'b') } });
  assert.equal(mesclar(a, b).pessoas.ana.removida, true);
  assert.equal(mesclar(b, a).pessoas.ana.removida, true);
});

test('mesclagem: ajustes e modelo ficam com o mais novo, e null perde', () => {
  const ajustesVelhos = { horaPassagem: '08:00', primeiroDia: 1, t: 2, por: 'a' };
  const ajustesNovos = { horaPassagem: '07:00', primeiroDia: 1, t: 3, por: 'b' };
  assert.deepEqual(mesclar(doc({ ajustes: ajustesVelhos }), doc({ ajustes: ajustesNovos })).ajustes, ajustesNovos);
  assert.deepEqual(mesclar(doc({ ajustes: ajustesVelhos }), doc()).ajustes, ajustesVelhos);
  assert.deepEqual(mesclar(doc(), doc()).modelo, null);
});

test('mesclagem: não altera as cópias recebidas', () => {
  const a = doc({ dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  const b = doc({ dias: { '2026-12-01': { p: 'bruno', t: 7, por: 'b' } } });
  const [antesA, antesB] = [structuredClone(a), structuredClone(b)];
  const resultado = mesclar(a, b);
  resultado.dias['2026-12-01'].p = 'mexido';
  assert.deepEqual(a, antesA);
  assert.deepEqual(b, antesB);
});

test('mesclagem: documento vazio é o elemento neutro', () => {
  const a = doc({ pessoas: { ana: pessoa('Ana', 1, 'a') }, dias: { '2026-12-01': { p: 'ana', t: 5, por: 'a' } } });
  assert.deepEqual(mesclar(a, documentoVazio()), a);
  assert.deepEqual(mesclar(documentoVazio(), a), a);
});

test('mesclagem: canonico ignora a ordem das chaves', () => {
  assert.equal(canonico({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } }), canonico({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  assert.equal(mesmoConteudo({ x: 1, y: 2 }, { y: 2, x: 1 }), true);
  assert.equal(mesmoConteudo({ x: 1 }, { x: 2 }), false);
});

/** Gerador pseudoaleatório com semente (mulberry32): a mesma semente, os mesmos casos. */
function sorteador(semente) {
  let estado = semente >>> 0;
  const proximo = () => {
    estado = (estado + 0x6D2B79F5) >>> 0;
    let x = estado;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return { inteiro: (n) => Math.floor(proximo() * n), escolher: (lista) => lista[Math.floor(proximo() * lista.length)] };
}

/** Uma cópia sorteada, com poucos valores possíveis para forçar conflitos e empates. */
function copiaSorteada(sorte) {
  const ids = ['ana', 'bruno', 'carla'];
  const aparelhos = ['a', 'b', 'c'];
  const pessoas = {};
  for (const id of ids) {
    if (sorte.inteiro(2)) {
      pessoas[id] = pessoa(sorte.escolher(['Ana', 'Bia', 'Caio']), sorte.inteiro(4), sorte.escolher(aparelhos), { removida: Boolean(sorte.inteiro(2)) });
    }
  }
  const dias = {};
  for (let dia = 1; dia <= 6; dia += 1) {
    if (sorte.inteiro(2)) {
      dias[`2026-12-0${dia}`] = { p: sorte.escolher([...ids, null]), t: sorte.inteiro(4), por: sorte.escolher(aparelhos) };
    }
  }
  const ajustes = sorte.inteiro(2)
    ? { horaPassagem: sorte.escolher(['07:00', '08:00']), primeiroDia: sorte.inteiro(2), t: sorte.inteiro(3), por: sorte.escolher(aparelhos) }
    : null;
  return doc({ pessoas, dias, ajustes });
}

test('mesclagem: comutativa, associativa e idempotente em 300 casos sorteados', () => {
  const sorte = sorteador(20261203);
  for (let caso = 0; caso < 300; caso += 1) {
    const [a, b, c] = [copiaSorteada(sorte), copiaSorteada(sorte), copiaSorteada(sorte)];
    assert.equal(canonico(mesclar(a, b)), canonico(mesclar(b, a)), `comutativa, caso ${caso}`);
    assert.equal(canonico(mesclar(mesclar(a, b), c)), canonico(mesclar(a, mesclar(b, c))), `associativa, caso ${caso}`);
    assert.equal(canonico(mesclar(a, a)), canonico(a), `idempotente, caso ${caso}`);
  }
});
