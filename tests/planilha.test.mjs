/**
 * Testes de app/js/ui/planilha.js: o toque num dia da edição em lote do mês
 * (o modo administrador e a Escala livre). O toque inverte o dia: o que já
 * mostra a pessoa do pincel fica sem ninguém, e qualquer outro fica com ela.
 * A mudança que devolve o dia à escala aceita sai da lista.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tocarNaPlanilha } from '../app/js/ui/planilha.js';

const congelado = (mudancas) => Object.freeze({ ...mudancas });

// Controles negativos: o toque que só pinta (o dia da pessoa do pincel não teria como ficar vazio), ou a mudança que
// fica na lista mesmo igual à escala aceita (o botão contaria uma alteração que não muda nada).
test('planilha: o toque no dia que já é da pessoa do pincel o deixa sem ninguém, e o seguinte o devolve', () => {
  const dia = { chave: '2027-01-12', pessoa: 'ana' };
  const vazio = tocarNaPlanilha(congelado({}), dia, 'ana');
  assert.deepEqual(vazio, { '2027-01-12': null }, 'o dia de Ana, com o pincel em Ana, fica sem ninguém');
  assert.deepEqual(tocarNaPlanilha(congelado(vazio), dia, 'ana'), {}, 'o toque seguinte o devolve a Ana: nada a gravar');
});

test('planilha: o dia de outra pessoa fica com a do pincel, e o toque seguinte o deixa sem ninguém', () => {
  const dia = { chave: '2027-01-12', pessoa: 'bruno' };
  const comAna = tocarNaPlanilha(congelado({}), dia, 'ana');
  assert.deepEqual(comAna, { '2027-01-12': 'ana' });
  const semNinguem = tocarNaPlanilha(congelado(comAna), dia, 'ana');
  assert.deepEqual(semNinguem, { '2027-01-12': null }, 'o dia que já mostra Ana fica sem ninguém');
  assert.deepEqual(tocarNaPlanilha(congelado(semNinguem), dia, 'ana'), { '2027-01-12': 'ana' }, 'e volta a Ana');
});

test('planilha: o dia vazio fica com a pessoa do pincel, e o toque seguinte o devolve vazio, sem mudança', () => {
  const dia = { chave: '2027-01-12', pessoa: null };
  const comAna = tocarNaPlanilha(congelado({}), dia, 'ana');
  assert.deepEqual(comAna, { '2027-01-12': 'ana' });
  assert.deepEqual(tocarNaPlanilha(congelado(comAna), dia, 'ana'), {}, 'vazio como na escala aceita: nada a gravar');
});

test('planilha: com o pincel em "Ninguém", o toque esvazia o dia, e não há pessoa a devolver', () => {
  const dia = { chave: '2027-01-12', pessoa: 'bruno' };
  const vazio = tocarNaPlanilha(congelado({}), dia, null);
  assert.deepEqual(vazio, { '2027-01-12': null });
  assert.deepEqual(tocarNaPlanilha(congelado(vazio), dia, null), { '2027-01-12': null }, 'o dia continua sem ninguém');
  assert.deepEqual(tocarNaPlanilha(congelado({}), { chave: '2027-01-13', pessoa: null }, null), {}, 'o dia já vazio não muda');
});

// Controle negativo: alterar a lista recebida (o congelamento faz a gravação lançar TypeError).
test('planilha: as mudanças dos outros dias ficam, e a lista recebida não muda', () => {
  const antes = congelado({ '2027-01-10': 'carla', '2027-01-11': null });
  const depois = tocarNaPlanilha(antes, { chave: '2027-01-12', pessoa: 'bruno' }, 'ana');
  assert.deepEqual(depois, { '2027-01-10': 'carla', '2027-01-11': null, '2027-01-12': 'ana' });
  assert.notEqual(depois, antes, 'a lista nova é outro objeto');
});
