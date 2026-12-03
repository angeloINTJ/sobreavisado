/**
 * Testes de app/js/dominio/datas.js: o dia como texto "AAAA-MM-DD", contas
 * de dias que atravessam mês, ano e ano bissexto, semana e grade do mês.
 *
 * Os dias da semana esperados foram conferidos num calendário: 2026-12-03 é
 * quinta; 2026-12-01 é terça; 2027-02-01 é segunda.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  chaveDe, dataDe, diaDaSemana, diasDaSemana, diasEntre, ehChave, ehHora, gradeDoMes, inicioDaSemana, instante,
  somarDias, ultimoDiaDoMes,
} from '../app/js/dominio/datas.js';

test('datas: chaveDe usa o fuso local e completa com zeros', () => {
  assert.equal(chaveDe(new Date(2026, 11, 3, 23, 59)), '2026-12-03');
  assert.equal(chaveDe(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
});

test('datas: dataDe devolve a meia-noite local do dia', () => {
  const data = dataDe('2026-12-03');
  assert.deepEqual([data.getFullYear(), data.getMonth(), data.getDate(), data.getHours(), data.getMinutes()], [2026, 11, 3, 0, 0]);
});

test('datas: ehChave aceita só dias que existem, no formato exato', () => {
  assert.equal(ehChave('2026-12-03'), true);
  assert.equal(ehChave('2028-02-29'), true);
  for (const ruim of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-5', '2026-12-03x', '', null, undefined, 20261203]) {
    assert.equal(ehChave(ruim), false, String(ruim));
  }
});

test('datas: somarDias atravessa mês, ano e fevereiro bissexto', () => {
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(somarDias('2026-03-01', -1), '2026-02-28');
  assert.equal(somarDias('2028-03-01', -1), '2028-02-29');
  assert.equal(somarDias('2026-12-03', 0), '2026-12-03');
  assert.equal(somarDias('2026-01-01', 365), '2027-01-01');
  assert.equal(somarDias('2026-01-01', -1), '2025-12-31');
});

test('datas: diasEntre conta b menos a, inclusive para trás', () => {
  assert.equal(diasEntre('2026-12-01', '2026-12-03'), 2);
  assert.equal(diasEntre('2026-12-03', '2026-12-01'), -2);
  assert.equal(diasEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(diasEntre('2026-01-01', '2027-01-01'), 365);
});

test('datas: diaDaSemana com 0 = domingo', () => {
  assert.equal(diaDaSemana('2026-12-03'), 4);
  assert.equal(diaDaSemana('2026-12-06'), 0);
  assert.equal(diaDaSemana('2026-12-05'), 6);
  assert.equal(diaDaSemana('2027-02-01'), 1);
});

test('datas: inicioDaSemana começa na segunda por padrão, ou no domingo', () => {
  assert.equal(inicioDaSemana('2026-12-03'), '2026-11-30');
  assert.equal(inicioDaSemana('2026-11-30'), '2026-11-30');
  assert.equal(inicioDaSemana('2026-12-06'), '2026-11-30', 'o domingo fecha a semana que começou na segunda');
  assert.equal(inicioDaSemana('2026-12-03', 0), '2026-11-29');
  assert.equal(inicioDaSemana('2026-12-06', 0), '2026-12-06');
});

test('datas: diasDaSemana devolve os sete dias da semana do dia', () => {
  assert.deepEqual(diasDaSemana('2026-12-03'), [
    '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
  ]);
  assert.deepEqual(diasDaSemana('2026-12-03', 0)[0], '2026-11-29');
});

test('datas: gradeDoMes cobre o mês em semanas inteiras', () => {
  const dezembro = gradeDoMes(2026, 12);
  assert.equal(dezembro.length, 5);
  assert.equal(dezembro[0][0], '2026-11-30');
  assert.equal(dezembro[4][6], '2027-01-03');
  assert.ok(dezembro.every((semana) => semana.length === 7));

  const domingo = gradeDoMes(2026, 12, 0);
  assert.equal(domingo[0][0], '2026-11-29');
  assert.equal(domingo.at(-1)[6], '2027-01-02');

  // Fevereiro de 2027 começa numa segunda e tem 28 dias: quatro semanas exatas.
  const fevereiro = gradeDoMes(2027, 2);
  assert.equal(fevereiro.length, 4);
  assert.equal(fevereiro[0][0], '2027-02-01');
  assert.equal(fevereiro[3][6], '2027-02-28');
});

test('datas: ultimoDiaDoMes conhece fevereiro bissexto', () => {
  assert.equal(ultimoDiaDoMes(2026, 12), '2026-12-31');
  assert.equal(ultimoDiaDoMes(2026, 2), '2026-02-28');
  assert.equal(ultimoDiaDoMes(2028, 2), '2028-02-29');
});

test('datas: ehHora aceita HH:MM de 00:00 a 23:59', () => {
  for (const boa of ['00:00', '07:30', '23:59']) assert.equal(ehHora(boa), true, boa);
  for (const ruim of ['24:00', '7:00', '07:60', '07:5', '', null, '0700']) assert.equal(ehHora(ruim), false, String(ruim));
});

test('datas: instante monta a data local no dia e na hora', () => {
  const momento = instante('2026-12-03', '07:30');
  assert.deepEqual([momento.getFullYear(), momento.getMonth(), momento.getDate(), momento.getHours(), momento.getMinutes()],
    [2026, 11, 3, 7, 30]);
});
