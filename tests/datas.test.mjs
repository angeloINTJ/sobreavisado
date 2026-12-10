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
  chaveDe, dataDe, diaDaSemana, diasCentrados, diasDaSemana, diasDoMes, diasEntre, ehChave, ehHora, ehMes, gradeDoMes,
  inicioDaSemana, instante, minutosDaHora, numeroDoDia, somarDias, ultimoDiaDoMes,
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

test('datas: diasCentrados coloca a chave exatamente no meio dos sete dias', () => {
  const domingo = diasCentrados('2026-12-06');
  assert.equal(domingo.length, 7);
  assert.equal(domingo[3], '2026-12-06');
  assert.deepEqual(domingo, [
    '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09',
  ]);

  const virada = diasCentrados('2027-01-01');
  assert.equal(virada[3], '2027-01-01');
  assert.deepEqual(virada, [
    '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04',
  ]);

  for (const dia of ['2026-11-30', '2026-12-03', '2026-12-05']) {
    const sete = diasCentrados(dia);
    assert.equal(sete.length, 7);
    assert.equal(sete[3], dia);
    assert.ok(sete.every((d, i) => i === 0 || d === somarDias(sete[i - 1], 1)));
  }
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

// ehMes e diasDoMes moravam em escala.js, privados; saíram para cá quando a
// proposta do mês (propostas.js) passou a receber o mês da barra de endereço.

test('datas: ehMes aceita só meses que existem, no formato exato', () => {
  for (const bom of ['2027-01', '2026-12', '2028-02']) assert.equal(ehMes(bom), true, bom);
  // A lista e o objeto viram o texto "2027-01" no teste da expressão: só o typeof os recusa.
  const ruins = [
    '2027-13', '2027-00', '2027-1', '27-01', '2027-01-01', ' 2027-01', '2027-01 ', 'janeiro', '',
    'constructor', '__proto__', 'toString', null, undefined, 202701, ['2027-01'], { toString: () => '2027-01' },
  ];
  for (const ruim of ruins) assert.equal(ehMes(ruim), false, JSON.stringify(ruim) ?? String(ruim));
});

test('datas: diasDoMes lista os dias do mês em ordem, de 28 a 31', () => {
  for (const [mes, tamanho] of [['2027-02', 28], ['2028-02', 29], ['2026-11', 30], ['2026-12', 31]]) {
    const dias = diasDoMes(mes);
    assert.equal(dias.length, tamanho, mes);
    assert.equal(dias[0], `${mes}-01`, mes);
    assert.equal(dias.at(-1), `${mes}-${tamanho}`, mes);
    assert.ok(dias.every((dia, indice) => indice === 0 || dia === somarDias(dias[indice - 1], 1)), `${mes}: dias seguidos`);
  }
});

test('datas: diasDoMes recusa o que não é mês, em vez de inventar um dia', () => {
  // Sem a conferência, "2027-13" daria ["2027-13-01"], um dia que não existe.
  for (const ruim of ['2027-13', 'constructor', '', null]) assert.throws(() => diasDoMes(ruim), TypeError, String(ruim));
});

// O número do dia é a régua do cruzamento entre equipes (dominio/vinculos.js). O oráculo é a regra do bissexto
// escrita aqui, sem a régua do app. Controle negativo: um número do dia com o bissexto por `% 4` apenas (erra 1900 e
// 2100) ou que conta do dia 1 de janeiro de 1970 como 1.
test('datas: o número do dia conta de 1970-01-01, ano a ano de 1900 a 2100, com a regra do bissexto', () => {
  assert.equal(numeroDoDia('1970-01-01'), 0);
  assert.equal(numeroDoDia('1969-12-31'), -1);
  assert.equal(numeroDoDia('2000-03-01'), 11017, '10957 dias até 2000 e mais 31 + 29');
  const bissexto = (ano) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  for (let ano = 1900; ano <= 2100; ano += 1) {
    const tamanho = numeroDoDia(`${ano + 1}-01-01`) - numeroDoDia(`${ano}-01-01`);
    assert.equal(tamanho, bissexto(ano) ? 366 : 365, String(ano));
    assert.equal(numeroDoDia(`${ano}-03-01`) - numeroDoDia(`${ano}-02-28`), bissexto(ano) ? 2 : 1, `${ano}: fevereiro`);
  }
});

test('datas: os minutos de uma hora contam da meia-noite', () => {
  assert.equal(minutosDaHora('00:00'), 0);
  assert.equal(minutosDaHora('08:00'), 480);
  assert.equal(minutosDaHora('18:30'), 1110);
  assert.equal(minutosDaHora('23:59'), 1439);
});
