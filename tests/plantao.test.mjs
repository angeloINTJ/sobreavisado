/**
 * Testes de app/js/dominio/plantao.js: quem está de sobreaviso num
 * instante, até quando, quem vem depois, a semana e o mês para a tela, a
 * contagem de dias e os próximos plantões de uma pessoa.
 *
 * A escala de referência (passagem às 08:00):
 *   01 e 02/12 ana · 03 e 04/12 bruno · 05 e 06/12 carla · 07/12 sem registro
 *   08/12 registro explícito de ninguém · depois, nada.
 * 2026-12-01 é terça; a semana de 03/12 vai de 30/11 (segunda) a 06/12.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  contagemDoMes, diaDePlantao, diaEncerrado, fimDoDia, mes, pessoaDoDia, plantaoAgora, proximosPlantoes, semana,
  semanaCentrada,
} from '../app/js/dominio/plantao.js';

const dia = (p) => ({ p, t: 1, por: 'teste' });

function escala(dias) {
  return {
    formato: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: null, ordem: 0, removida: false, t: 1, por: 'teste' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'teste' },
      carla: { nome: 'Carla', telefone: '', foto: null, ordem: 2, removida: false, t: 1, por: 'teste' },
    },
    dias,
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'teste' },
  };
}

const DOC = escala({
  '2026-12-01': dia('ana'),
  '2026-12-02': dia('ana'),
  '2026-12-03': dia('bruno'),
  '2026-12-04': dia('bruno'),
  '2026-12-05': dia('carla'),
  '2026-12-06': dia('carla'),
  '2026-12-08': dia(null),
});

const PASSAGEM = { horaPassagem: '08:00' };

test('plantão: diaDePlantao devolve o dia anterior antes da hora da passagem', () => {
  assert.equal(diaDePlantao(new Date(2026, 11, 3, 7, 59), '08:00'), '2026-12-02');
  assert.equal(diaDePlantao(new Date(2026, 11, 3, 8, 0), '08:00'), '2026-12-03');
  assert.equal(diaDePlantao(new Date(2026, 11, 3, 0, 0), '00:00'), '2026-12-03');
  assert.equal(diaDePlantao(new Date(2026, 11, 2, 23, 59), '00:00'), '2026-12-02');
  assert.equal(diaDePlantao(new Date(2027, 0, 1, 6, 0), '07:00'), '2026-12-31', 'atravessa o ano');
});

test('plantão: pessoaDoDia devolve o id, ou null sem registro e com registro de ninguém', () => {
  assert.equal(pessoaDoDia(DOC, '2026-12-03'), 'bruno');
  assert.equal(pessoaDoDia(DOC, '2026-12-07'), null);
  assert.equal(pessoaDoDia(DOC, '2026-12-08'), null);
});

test('plantão: antes da passagem, quem responde ainda é o do dia anterior', () => {
  const agora = plantaoAgora(DOC, new Date(2026, 11, 3, 7, 59), PASSAGEM);
  assert.equal(agora.dia, '2026-12-02');
  assert.equal(agora.pessoa, 'ana');
  assert.equal(agora.desde, '2026-12-01');
  assert.equal(agora.ate, '2026-12-03');
  assert.equal(agora.fimEm.getTime(), new Date(2026, 11, 3, 8, 0).getTime());
  assert.equal(agora.proxima, 'bruno');
});

test('plantão: na hora da passagem o celular já é do próximo', () => {
  const agora = plantaoAgora(DOC, new Date(2026, 11, 3, 8, 0), PASSAGEM);
  assert.deepEqual(
    { dia: agora.dia, pessoa: agora.pessoa, desde: agora.desde, ate: agora.ate, proxima: agora.proxima },
    { dia: '2026-12-03', pessoa: 'bruno', desde: '2026-12-03', ate: '2026-12-05', proxima: 'carla' },
  );
  assert.equal(agora.fimEm.getTime(), new Date(2026, 11, 5, 8, 0).getTime());
});

test('plantão: o bloco seguinte sem ninguém dá proxima null', () => {
  const agora = plantaoAgora(DOC, new Date(2026, 11, 6, 20, 0), PASSAGEM);
  assert.equal(agora.pessoa, 'carla');
  assert.equal(agora.desde, '2026-12-05');
  assert.equal(agora.ate, '2026-12-07');
  assert.equal(agora.proxima, null);
});

test('plantão: um dia sem ninguém forma bloco com os dias vazios seguintes', () => {
  const agora = plantaoAgora(DOC, new Date(2026, 11, 7, 9, 0), PASSAGEM);
  assert.deepEqual(
    { dia: agora.dia, pessoa: agora.pessoa, desde: agora.desde, ate: agora.ate, fimEm: agora.fimEm, proxima: agora.proxima },
    { dia: '2026-12-07', pessoa: null, desde: '2026-12-07', ate: null, fimEm: null, proxima: null },
  );
});

test('plantão: a procura para no limite de dias, para trás e para a frente', () => {
  const dias = {};
  for (let d = 1; d <= 31; d += 1) dias[`2026-12-${String(d).padStart(2, '0')}`] = dia('ana');
  const longa = escala(dias);

  const semLimite = plantaoAgora(longa, new Date(2026, 11, 10, 12, 0), PASSAGEM);
  assert.equal(semLimite.desde, '2026-12-01');
  assert.equal(semLimite.ate, '2027-01-01', 'o primeiro dia sem ana');
  assert.equal(semLimite.proxima, null);

  const curta = plantaoAgora(longa, new Date(2026, 11, 10, 12, 0), { horaPassagem: '08:00', limite: 5 });
  assert.equal(curta.desde, '2026-12-05', 'no máximo 5 dias para trás');
  assert.equal(curta.ate, null, 'nenhuma troca nos 5 dias seguintes');
  assert.equal(curta.fimEm, null);
});

test('plantão: semana traz os sete dias com hoje e as passagens marcadas', () => {
  const dias = semana(DOC, '2026-12-03', '2026-12-03');
  assert.deepEqual(dias.map((d) => d.chave), [
    '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
  ]);
  assert.deepEqual(dias.map((d) => d.pessoa), [null, 'ana', 'ana', 'bruno', 'bruno', 'carla', 'carla']);
  assert.deepEqual(dias.map((d) => d.hoje), [false, false, false, true, false, false, false]);
  assert.deepEqual(dias.map((d) => d.troca), [false, true, false, true, false, true, false]);
});

test('plantão: semana começando no domingo', () => {
  const dias = semana(DOC, '2026-12-03', '2026-12-03', 0);
  assert.equal(dias[0].chave, '2026-11-29');
  assert.equal(dias[6].chave, '2026-12-05');
});

test('plantão: semanaCentrada centraliza o dia escolhido e marca hoje e trocas', () => {
  const atual = semanaCentrada(DOC, '2026-12-04', '2026-12-04');
  assert.equal(atual.length, 7);
  assert.equal(atual[3].chave, '2026-12-04');
  assert.equal(atual[3].hoje, true);
  assert.deepEqual(atual.map((d) => d.chave), [
    '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07',
  ]);
  assert.deepEqual(atual.map((d) => d.pessoa), ['ana', 'ana', 'bruno', 'bruno', 'carla', 'carla', null]);
  assert.deepEqual(atual.map((d) => d.troca), [true, false, true, false, true, false, false]);

  const proxima = semanaCentrada(DOC, '2026-12-11', '2026-12-04');
  assert.equal(proxima[3].chave, '2026-12-11');
  assert.equal(proxima.some((d) => d.hoje), false, 'outra semana não marca hoje');
});

test('plantão: mês traz a grade com os dias de fora marcados', () => {
  const grade = mes(DOC, 2026, 12, '2026-12-03');
  assert.equal(grade.length, 5);
  assert.deepEqual(grade[0][0], { chave: '2026-11-30', pessoa: null, doMes: false, hoje: false, troca: false });
  assert.deepEqual(grade[0][3], { chave: '2026-12-03', pessoa: 'bruno', doMes: true, hoje: true, troca: true });
  assert.deepEqual(grade[4][6], { chave: '2027-01-03', pessoa: null, doMes: false, hoje: false, troca: false });
});

test('plantão: contagemDoMes conta só os dias do mês', () => {
  assert.deepEqual(contagemDoMes(DOC, 2026, 12), { porPessoa: { ana: 2, bruno: 2, carla: 2 }, semNinguem: 25 });
  assert.deepEqual(contagemDoMes(DOC, 2026, 11), { porPessoa: {}, semNinguem: 30 });
});

test('plantão: proximosPlantoes corta o bloco que começou antes e respeita o máximo', () => {
  assert.deepEqual(proximosPlantoes(DOC, 'carla', '2026-12-03'), [{ inicio: '2026-12-05', fim: '2026-12-06', dias: 2 }]);
  assert.deepEqual(proximosPlantoes(DOC, 'ana', '2026-12-02'), [{ inicio: '2026-12-02', fim: '2026-12-02', dias: 1 }]);
  assert.deepEqual(proximosPlantoes(DOC, 'ana', '2026-12-03'), []);

  const salteada = escala({
    '2026-12-01': dia('ana'), '2026-12-03': dia('ana'), '2026-12-05': dia('ana'), '2026-12-07': dia('ana'),
  });
  assert.deepEqual(proximosPlantoes(salteada, 'ana', '2026-12-01', { maximo: 2 }), [
    { inicio: '2026-12-01', fim: '2026-12-01', dias: 1 },
    { inicio: '2026-12-03', fim: '2026-12-03', dias: 1 },
  ]);
  assert.deepEqual(proximosPlantoes(salteada, 'ana', '2026-12-01', { limite: 3 }), [
    { inicio: '2026-12-01', fim: '2026-12-01', dias: 1 },
    { inicio: '2026-12-03', fim: '2026-12-03', dias: 1 },
  ], 'a janela de 3 dias vai de 01 a 03/12');
});

test('plantão: nenhuma função altera o documento recebido', () => {
  const antes = structuredClone(DOC);
  plantaoAgora(DOC, new Date(2026, 11, 3, 9, 0), PASSAGEM);
  semana(DOC, '2026-12-03', '2026-12-03');
  semanaCentrada(DOC, '2026-12-03', '2026-12-03');
  mes(DOC, 2026, 12, '2026-12-03');
  contagemDoMes(DOC, 2026, 12);
  proximosPlantoes(DOC, 'ana', '2026-12-01');
  assert.deepEqual(DOC, antes);
});

test('plantão: fimDoDia é a passagem do dia seguinte, na hora da passagem', () => {
  assert.equal(fimDoDia('2026-12-03', '08:00').getTime(), new Date(2026, 11, 4, 8, 0).getTime());
  assert.equal(fimDoDia('2026-12-03', '00:00').getTime(), new Date(2026, 11, 4, 0, 0).getTime());
  assert.equal(fimDoDia('2027-02-28', '07:30').getTime(), new Date(2027, 2, 1, 7, 30).getTime(), 'atravessa o mês');
  assert.equal(fimDoDia('2026-12-31', '08:00').getTime(), new Date(2027, 0, 1, 8, 0).getTime(), 'atravessa o ano');
});

test('plantão: diaEncerrado muda no instante exato da passagem, com a passagem às 08:00', () => {
  // O dia 03 vai de 03/12 às 08:00 até 04/12 às 08:00.
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 7, 59, 59, 999), '08:00'), false, '1 ms antes do fim');
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 8, 0, 0, 0), '08:00'), true, 'no instante do fim');
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 8, 0, 0, 1), '08:00'), true, '1 ms depois do fim');
});

test('plantão: diaEncerrado muda no instante exato da passagem, com a passagem às 00:00', () => {
  // O dia 03 vai de 03/12 às 00:00 até 04/12 às 00:00.
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 3, 23, 59, 59, 999), '00:00'), false, '1 ms antes do fim');
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 0, 0, 0, 0), '00:00'), true, 'no instante do fim');
});

test('plantão: diaEncerrado conta o dia de plantão, não o dia do calendário', () => {
  // Às 03:00 de 04/12 o calendário já está no dia 4, mas com a passagem às 08:00 quem responde ainda é o do dia 3.
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 3, 0), '08:00'), false);
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 3, 20, 0), '08:00'), false, 'o dia em curso');
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 2, 12, 0), '08:00'), false, 'um dia que ainda vem');
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 20, 12, 0), '08:00'), true, 'um dia bem passado');
  // O mesmo instante com outra hora de passagem dá outra resposta: a hora entra na conta.
  assert.equal(diaEncerrado('2026-12-03', new Date(2026, 11, 4, 3, 0), '00:00'), true);
});
